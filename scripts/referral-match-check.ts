// Confere o reconhecimento do "Quem indicou?" com os textos reais dos clientes.
// Uso: npm run test:referral (Node 22.18+ roda TypeScript direto).
import assert from "node:assert/strict";
import { test } from "node:test";
import { matchReferral, normalizeReferralText, referralSalesOf, soldWhileAffiliate, type ReferralAffiliate, type ReferralCandidateOrder } from "../src/domain/referral-match.ts";

const thais: ReferralAffiliate = { id: "thais", name: "Thais Favero", code: "thaise5c", email: "contato.loja@exemplo.com" };
const ana: ReferralAffiliate = { id: "ana", name: "Ana Souza", code: "ana3f1", email: "ana@exemplo.com" };
const bruno: ReferralAffiliate = { id: "bruno", name: "Bruno Lima", code: "bruno7c2", email: "bruno@exemplo.com" };
const approved = [thais, ana, bruno];

/** Textos que os clientes escreveram para a Thais Favero (código thaise5c). */
const REAL_EXAMPLES: [string, "strong" | "medium" | "ambiguous"][] = [
  ["Thais Favero", "strong"],
  ["@thaisfavero", "strong"],
  ["Thaís", "medium"],
  ["Thaís Favero", "strong"],
  ["Thais", "medium"],
  ["@athaisfavero", "strong"],
  ["Thaisfavero", "strong"],
  ["thais", "medium"],
  ["Thais Curso", "medium"],
  ["THAÍS FAVERO", "strong"],
  ["Curso Thais", "medium"],
  ["@thays Favero", "strong"],
  ["THAIS", "medium"],
  ["Grupo Da Thaís", "medium"],
  ["athaisfavero", "strong"],
  ["THAIS FAVORO", "strong"],
  ["Thais Favaro", "strong"],
  ["THAIS AFARO", "strong"],
  ["Dani E Thaís", "ambiguous"],
];

for (const [typed, strength] of REAL_EXAMPLES) {
  test(`"${typed}" -> Thais (${strength})`, () => {
    assert.deepEqual(matchReferral(typed, approved), [{ affiliateId: "thais", strength }]);
  });
}

test("normaliza acento, @, caixa e símbolos", () => {
  assert.equal(normalizeReferralText("  @Thaís_Fávero!! "), "thais favero");
});

test("código e e-mail do afiliado contam como nome igual", () => {
  assert.deepEqual(matchReferral("cupom THAISE5C", approved), [{ affiliateId: "thais", strength: "strong" }]);
  const withEmail = { ...thais, email: "thais.favero.oficial@gmail.com" };
  assert.deepEqual(matchReferral("thaisfaverooficial", [withEmail]), [{ affiliateId: "thais", strength: "strong" }]);
});

test("texto sem afiliado não casa", () => {
  for (const typed of ["Mariana Lima", "Instagram", "Thiago", "Grupo de vendas", "", "   ", "Analu"]) {
    assert.deepEqual(matchReferral(typed, approved), [], typed);
  }
});

test("primeiro nome com uma letra diferente fica só parecido (não vem marcado)", () => {
  assert.deepEqual(matchReferral("Taís", approved), [{ affiliateId: "thais", strength: "medium" }]);
});

test("nome junto não casa dentro de outro nome com espaço", () => {
  const anaLima: ReferralAffiliate = { id: "analima", name: "Ana Lima", code: "anal9x", email: "x@exemplo.com" };
  assert.deepEqual(matchReferral("Mariana Lima", [anaLima]), []);
});

test("primeiro nome de dois afiliados fica ambíguo para os dois", () => {
  const otherThais: ReferralAffiliate = { id: "thais2", name: "Thaís Lima", code: "thais77", email: "t@exemplo.com" };
  assert.deepEqual(matchReferral("Thais", [thais, otherThais]), [
    { affiliateId: "thais", strength: "ambiguous" },
    { affiliateId: "thais2", strength: "ambiguous" },
  ]);
  assert.deepEqual(matchReferral("Thais Favero", [thais, otherThais]), [{ affiliateId: "thais", strength: "strong" }]);
});

test("duas pessoas no texto ficam ambíguas, mesmo com nome completo", () => {
  assert.deepEqual(matchReferral("Ana e Thais", approved), [
    { affiliateId: "thais", strength: "ambiguous" },
    { affiliateId: "ana", strength: "ambiguous" },
  ]);
  assert.deepEqual(matchReferral("Thais Favero & Dani", approved), [{ affiliateId: "thais", strength: "ambiguous" }]);
});

test("carrinho vira uma venda só, com o total somado", () => {
  const order = (code: string, cartCode: string | null, total: number, createdAt: string): ReferralCandidateOrder => ({
    code,
    cartCode,
    createdAt,
    deliveredAt: null,
    status: "paid",
    customerName: "Cliente",
    referredBy: "Thais",
    accountId: null,
    accountHandle: `@${code}`,
    accountCategory: null,
    accountFollowers: null,
    total,
  });
  const sales = referralSalesOf([
    order("JD-AAAAA1", null, 100, "2026-01-01"),
    order("JD-CART01", "JD-CART01", 200, "2026-02-01"),
    order("JD-CART02", "JD-CART01", 300, "2026-02-01"),
  ]);
  assert.deepEqual(
    sales.map((sale) => [sale.code, sale.orders.length, sale.total]),
    [
      ["JD-CART01", 2, 500],
      ["JD-AAAAA1", 1, 100],
    ],
  );
});

test("venda de antes da aprovação do afiliado não entra para ele", () => {
  const approvedAt = "2026-12-03T15:00:00+00:00";
  assert.equal(soldWhileAffiliate({ createdAt: "2026-11-27T12:00:00.000Z" }, { approvedAt }), false);
  assert.equal(soldWhileAffiliate({ createdAt: "2026-12-03T14:59:59-03:00" }, { approvedAt }), true);
  assert.equal(soldWhileAffiliate({ createdAt: "2026-12-04T10:00:00+00:00" }, { approvedAt }), true);
  assert.equal(soldWhileAffiliate({ createdAt: "2026-01-01T00:00:00Z" }, { approvedAt: null }), true);
});

test("código antigo do afiliado (trocado por um escolhido) ainda casa", () => {
  const pamela: ReferralAffiliate = { id: "pamela", name: "Pamela Costa", code: "pamela", previousCodes: ["pamelac6e"], email: "p@exemplo.com" };
  assert.deepEqual(matchReferral("código pamelac6e", [pamela, ana]), [{ affiliateId: "pamela", strength: "strong" }]);
  assert.deepEqual(matchReferral("cupom PAMELA", [pamela, ana]), [{ affiliateId: "pamela", strength: "strong" }]);
});
