// Testa a migration auto_referral_and_outside_sales num Postgres em memória: o "Quem indicou?" credita o afiliado só
// quando não há dúvida, o link de WhatsApp recebe o primeiro nome, a venda por fora baixa a conta e entra no
// financeiro, e a troca de conta aponta o pedido para a conta nova sem lançar receita de novo.
// Uso: npm run db:test:outside-sales
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");
const ADMIN_ID = "00000000-0000-0000-0000-0000000ad001";
const HELPER_ID = "00000000-0000-0000-0000-0000000ad002";
const SESSION_OF = { [ADMIN_ID]: "00000000-0000-0000-0000-0000000ad101", [HELPER_ID]: "00000000-0000-0000-0000-0000000ad102" };
const AFFILIATES = [
  ["00000000-0000-0000-0000-0000000af001", "thaise5c", "Thaís Favero", "approved"],
  ["00000000-0000-0000-0000-0000000af002", "amanda131", "Amanda C Silva", "approved"],
  ["00000000-0000-0000-0000-0000000af003", "amanda5ee", "Amanda Carolina Figueira", "approved"],
  ["00000000-0000-0000-0000-0000000af004", "gimena", "Juan Machado", "approved"],
  ["00000000-0000-0000-0000-0000000af005", "paolla12c", "Paolla Ribeiro", "pending"],
];
const [THAIS, AMANDA_SILVA, , JUAN] = AFFILIATES.map(([id]) => id);

const db = new PGlite({ extensions: { pgcrypto } });
let failures = 0;

function check(condition, message) {
  if (condition) return console.log(`  ok  ${message}`);
  failures += 1;
  console.error(`  FALHOU  ${message}`);
}

const one = async (sql, params) => (await db.query(sql, params)).rows[0];

async function errorOf(fn) {
  try {
    await fn();
    return "";
  } catch (error) {
    return String(error.message);
  }
}

async function as(role, userId, fn) {
  const claims = JSON.stringify({ sub: userId, role, aal: "aal1", session_id: SESSION_OF[userId] });
  await db.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [userId ?? "", claims]);
  await db.exec(`set role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role;");
    await db.query(`select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false)`);
  }
}

let counter = 0;
async function newAccount() {
  counter += 1;
  const row = await one(
    `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
     values ($1, 'tiktok', 'Conta ' || $1, '@' || $1, 1000, 50000, '{"likes": 10, "following": 0}') returning id`,
    [`conta-${counter}`],
  );
  return row.id;
}

async function paidOrder({ referredBy = null, delivered = false } = {}) {
  const accountId = await newAccount();
  const code = `JD-T${String(counter).padStart(5, "0")}`;
  await db.query(
    `insert into public.orders (code, account_id, account_handle, account_name, account_platform, customer_name, customer_whatsapp,
       payment_method, total_cents, expires_at, customer_source, customer_referred_by)
     select $1, a.id, a.handle, a.display_name, a.platform, 'Cliente Teste', '21977776666', 'pix', a.price_cents, now() + interval '1 hour',
       'referral', $3 from public.accounts a where a.id = $2`,
    [code, accountId, referredBy],
  );
  await db.query(`update public.orders set status = 'paid' where code = $1`, [code]);
  if (delivered) await db.query(`update public.orders set status = 'delivered' where code = $1`, [code]);
  return { accountId, code };
}

const statusOf = async (id) => (await one(`select status from public.accounts where id = $1`, [id])).status;

async function setup() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'admin@exemplo.com'), ('${HELPER_ID}', 'ajudante@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into public.admin_users (user_id, name, role, permissions) values ('${HELPER_ID}', 'Ajudante', 'helper', '{accounts}');
    insert into auth.sessions (id, user_id) values ('${SESSION_OF[ADMIN_ID]}', '${ADMIN_ID}'), ('${SESSION_OF[HELPER_ID]}', '${HELPER_ID}');
    update public.affiliate_program set enabled = true;
  `);
  for (const [id, code, name, status] of AFFILIATES) {
    const userId = id.replace("af0", "af1");
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [userId, `${code}@exemplo.com`]);
    await db.query(
      `insert into public.affiliates (id, user_id, code, name, email, whatsapp, status, terms_accepted_at, terms_sha256)
       values ($1, $2, $3, $4, $5, '84991234567', $6, now(), repeat('a', 64))`,
      [id, userId, code, name, `${code}@exemplo.com`, status],
    );
  }
}

async function recognizesNames() {
  console.log("\nquem indicou");
  const cases = [
    ["@thaisfavero", THAIS], ["THAÍS FAVERO", THAIS], ["thais", THAIS], ["Grupo da Thaís", THAIS], ["@athaisfavero", THAIS],
    ["Thaís", THAIS], ["código THAISE5C", THAIS], ["Gimena", JUAN], ["Amanda Silva", AMANDA_SILVA],
    ["Amanda", null], ["Dani e Thaís", null], ["Thais Favoro", null], ["Paolla Ribeiro", null], ["insta", null], ["", null], [null, null],
    ["Mariana Nacif", null],
  ];
  for (const [typed, expected] of cases) {
    const { id } = await one(`select public.referral_affiliate_for($1) as id`, [typed]);
    check(id === expected, `${JSON.stringify(typed)} -> ${expected ? AFFILIATES.find(([a]) => a === expected)[2] : "fica para conferir"}`);
  }
}

async function creditsOnPayment() {
  console.log("\ncomissão sozinha");
  const sure = await paidOrder({ referredBy: "Thaís Favero" });
  const commission = await one(`select affiliate_id, via, status from public.affiliate_commissions where order_code = $1`, [sure.code]);
  check(commission?.affiliate_id === THAIS && commission.via === "manual" && commission.status === "pending", "nome certo: comissão pendente para o afiliado");
  const doubt = await paidOrder({ referredBy: "Amanda" });
  check(!(await one(`select 1 from public.affiliate_commissions where order_code = $1`, [doubt.code])), "nome de duas pessoas: sem comissão");
  const pending = await as("authenticated", ADMIN_ID, () => db.query(`select code from public.referral_match_candidates()`));
  const codes = pending.rows.map((row) => row.code);
  check(codes.includes(doubt.code) && !codes.includes(sure.code), "só a venda com dúvida fica em Vendas para conferir");
  await db.query(`update public.orders set status = 'canceled' where code = $1`, [sure.code]);
  const canceled = await one(`select status from public.affiliate_commissions where order_code = $1`, [sure.code]);
  check(canceled.status === "canceled", "pedido cancelado derruba a comissão");
}

async function firstName() {
  console.log("\nnome no link");
  const nameOf = (code) => as("anon", null, () => one(`select public.affiliate_first_name($1) as name`, [code])).then((row) => row.name);
  check((await nameOf("thaise5c")) === "Thaís", "visitante recebe só o primeiro nome");
  check((await nameOf("paolla12c")) === null && (await nameOf("naoexiste")) === null, "afiliado pendente ou código errado: sem nome");
  const denied = await as("anon", null, () => errorOf(() => db.query(`select public.referral_affiliate_for('thais')`)));
  check(denied.includes("permission denied"), "visitante não consulta o reconhecimento de nomes");
}

const sell = (accountId, whatsapp = "(84) 98888-7777", amount = 45000) =>
  db.query(`select public.register_outside_sale($1, 'Maria Souza', $2, $3, 'pix')`, [accountId, whatsapp, amount]);
const swap = (from, to, restock) => one(`select public.swap_customer_account($1, $2, $3) as data`, [from, to, restock]).then((row) => row.data);

async function outsideSale() {
  console.log("\nvenda por fora");
  const accountId = await newAccount();
  await as("authenticated", ADMIN_ID, () => sell(accountId));
  const revenue = await one(
    `select r.amount_cents, r.category, c.name, c.whatsapp from public.revenues r join public.customers c on c.id = r.customer_id where r.account_id = $1`,
    [accountId],
  );
  check((await statusOf(accountId)) === "sold", "a conta vira vendida");
  check(revenue?.amount_cents === 45000 && revenue.category === "account_sale" && revenue.whatsapp === "84988887777", "receita e cliente entram juntos");
  check((await as("authenticated", ADMIN_ID, () => errorOf(() => sell(accountId)))).includes("account_unavailable"), "a mesma conta não vende duas vezes");
  const other = await newAccount();
  await as("authenticated", ADMIN_ID, () => sell(other, "5584988887777"));
  check((await one(`select count(*)::int as n from public.customers`)).n === 1, "cliente que volta não é cadastrado de novo");
  const free = await newAccount();
  check((await as("authenticated", HELPER_ID, () => errorOf(() => sell(free)))).includes("forbidden"), "ajudante sem Financeiro não lança venda");
  check((await as("authenticated", ADMIN_ID, () => errorOf(() => sell(free, "123")))).includes("invalid_whatsapp"), "WhatsApp inválido é recusado");
  check((await statusOf(free)) === "available", "a recusa não mexe na conta");
  const { accountId: taken } = await paidOrder();
  check((await as("authenticated", ADMIN_ID, () => errorOf(() => sell(taken)))).includes("account_unavailable"), "conta de pedido pago não sai por fora");
  await db.query(`update public.accounts set status = 'available' where id = $1`, [taken]);
  check((await as("authenticated", ADMIN_ID, () => errorOf(() => sell(taken)))) === "", "conta que o Jota devolveu para disponível sai por fora");
  return accountId;
}

async function swaps(outsideAccountId) {
  console.log("\ntroca de conta");
  const revenues = () => one(`select count(*)::int as n, coalesce(sum(amount_cents), 0)::int as total from public.revenues`);
  const before = await revenues();

  const delivered = await paidOrder({ delivered: true });
  const replacement = await newAccount();
  const result = await as("authenticated", ADMIN_ID, () => swap(delivered.accountId, replacement, true));
  const order = await one(`select account_id, account_handle, status, total_cents from public.orders where code = $1`, [delivered.code]);
  check(order.account_id === replacement && order.status === "delivered" && order.total_cents === 50000, "o pedido entregue aponta para a conta nova, com o mesmo valor");
  check((await statusOf(replacement)) === "sold" && (await statusOf(delivered.accountId)) === "available", "a nova fica vendida e a antiga volta");
  check(result.customer_name === "Cliente Teste" && result.order_code === delivered.code, "devolve quem recebe a conta");

  const paid = await paidOrder();
  const second = await newAccount();
  await as("authenticated", ADMIN_ID, () => swap(paid.accountId, second, false));
  check((await statusOf(second)) === "reserved" && (await statusOf(paid.accountId)) === "sold", "pedido não entregue: a nova fica reservada; sem devolver, a antiga fica vendida");
  await db.query(`update public.orders set status = 'delivered' where code = $1`, [paid.code]);
  check((await statusOf(second)) === "sold", "ao entregar, a conta nova vira vendida");

  const third = await newAccount();
  const fourth = await newAccount();
  const outside = await as("authenticated", ADMIN_ID, () => swap(outsideAccountId, third, true));
  check(outside.customer_name === "Maria Souza" && outside.order_code === null, "troca de venda por fora acha o cliente");
  check(Boolean(await one(`select 1 from public.revenues where account_id = $1`, [third])), "a receita passa para a conta nova");

  const resold = await paidOrder({ delivered: true });
  await db.query(`update public.orders set created_at = now() - interval '10 days' where code = $1`, [resold.code]);
  await db.query(`update public.accounts set status = 'available' where id = $1`, [resold.accountId]);
  await as("authenticated", ADMIN_ID, () => sell(resold.accountId));
  before.n += 1;
  before.total += 45000;
  const latest = await as("authenticated", ADMIN_ID, async () => swap(resold.accountId, fourth, true));
  check(latest.customer_name === "Maria Souza" && latest.order_code === null, "conta revendida: vale o cliente da venda mais nova");

  const after = await revenues();
  check(before.n === after.n && before.total === after.total, "nenhuma troca lança receita de novo");

  const [freeA, freeB] = [await newAccount(), await newAccount()];
  check((await as("authenticated", ADMIN_ID, () => errorOf(() => swap(freeA, freeB, true)))).includes("invalid_swap"), "conta que ninguém comprou não entra na troca");
  check((await as("authenticated", HELPER_ID, () => errorOf(() => swap(third, freeB, true)))).includes("forbidden"), "ajudante sem Pedidos não troca");
  check((await as("anon", null, () => errorOf(() => swap(third, freeB, true)))).includes("permission denied"), "visitante não troca");
}

await setup();
await recognizesNames();
await creditsOnPayment();
await firstName();
await swaps(await outsideSale());
console.log(failures === 0 ? "\ntudo ok" : `\n${failures} falha(s)`);
process.exit(failures === 0 ? 0 : 1);
