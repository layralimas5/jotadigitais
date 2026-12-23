// Testa a troca de conta com "Conta banida" num Postgres em memória: a conta fica em observação, a comissão trava, e a
// observação some quando a conta volta a ser vendável.
// Uso: npm run db:test:account-bans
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
  ["00000000-0000-0000-0000-0000000af001", "thaise5c", "Thais Favero"],
  ["00000000-0000-0000-0000-0000000af002", "amanda131", "Amanda C Silva"],
  ["00000000-0000-0000-0000-0000000af003", "amanda5ee", "Amanda Carolina Figueira"],
  ["00000000-0000-0000-0000-0000000af004", "gimena", "Juan Machado"],
  ["00000000-0000-0000-0000-0000000af005", "victor7ee", "Victor Oliveira Costa"],
  ["00000000-0000-0000-0000-0000000af006", "marilad47", "Marila Avila"],
  ["00000000-0000-0000-0000-0000000af007", "patriciabda", "Patricia Martins"],
];
const [THAIS, , , JUAN, , , PATRICIA] = AFFILIATES.map(([id]) => id);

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
  const code = `JD-B${String(counter).padStart(5, "0")}`;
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
const commissionOf = (code) => one(`select status, canceled_reason from public.affiliate_commissions where order_code = $1`, [code]);
const orderOf = (code) => one(`select * from public.orders where code = $1`, [code]);
const ban = (code, resolution, amount, newAccountId = null, note = null) =>
  one(`select public.report_banned_account($1, $2, $3, $4, $5) as data`, [code, resolution, amount, newAccountId, note]).then((row) => row.data);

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
  for (const [id, code, name] of AFFILIATES) {
    const userId = id.replace("af0", "af1");
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [userId, `${code}@exemplo.com`]);
    await db.query(
      `insert into public.affiliates (id, user_id, code, name, email, whatsapp, status, terms_accepted_at, terms_sha256)
       values ($1, $2, $3, $4, $5, '84991234567', 'approved', now(), repeat('a', 64))`,
      [id, userId, code, name, `${code}@exemplo.com`],
    );
  }
}

const banOf = (id) => one(`select banned_at, note from public.account_bans where account_id = $1`, [id]);
const swapBanned = (from, to, note = null) =>
  one(`select public.swap_banned_account($1, $2, $3) as data`, [from, to, note]).then((row) => row.data);
const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);

async function swapFromAccounts() {
  console.log("\ntroca com conta banida");
  const sale = await paidOrder({ referredBy: "Thais Favero", delivered: true });
  const fresh = await newAccount();
  const result = await asAdmin(() => swapBanned(sale.accountId, fresh, "  ver na sexta  "));
  const order = await orderOf(sale.code);
  check(result.order_code === sale.code && result.customer_name === "Cliente Teste", "devolve quem recebe a conta nova");
  check(order.account_id === fresh && order.ban_resolution === "replacement" && order.banned_account_handle !== order.account_handle, "o pedido vai para Banidas com a conta nova");
  check((await statusOf(sale.accountId)) === "sold" && (await statusOf(fresh)) === "sold", "a banida não volta para a vitrine");
  check((await banOf(sale.accountId))?.note === "ver na sexta", "a banida fica em observação com a anotação");
  const commission = await commissionOf(sale.code);
  check(commission.status === "canceled" && commission.canceled_reason === "account_banned", "a comissão trava");

  const again = await newAccount();
  await asAdmin(() => swapBanned(fresh, again));
  check((await orderOf(sale.code)).account_id === again && Boolean(await banOf(fresh)), "a conta nova também pode ser banida e trocada");

  const outside = await newAccount();
  const outsideNew = await newAccount();
  await asAdmin(() => db.query(`select public.register_outside_sale($1, 'Maria Souza', '84988887777', 45000, 'pix')`, [outside]));
  const outsideResult = await asAdmin(() => swapBanned(outside, outsideNew));
  check(outsideResult.order_code === null && Boolean(await banOf(outside)), "venda por fora também entra em observação");

  const common = await paidOrder({ delivered: true });
  const commonNew = await newAccount();
  await asAdmin(() => db.query(`select public.swap_customer_account($1, $2, false)`, [common.accountId, commonNew]));
  check(!(await banOf(common.accountId)) && (await orderOf(common.code)).banned_at === null, "troca comum não marca banida");
}

async function fromOrders() {
  console.log("\nconta banida em Pedidos");
  const sale = await paidOrder({ delivered: true });
  await asAdmin(() => ban(sale.code, "money", 50000, null, "TikTok baniu"));
  check((await banOf(sale.accountId))?.note === "TikTok baniu", "também entra em observação");
}

async function leaving() {
  console.log("\nsair da observação");
  const make = async () => {
    const sale = await paidOrder({ delivered: true });
    const fresh = await newAccount();
    await asAdmin(() => swapBanned(sale.accountId, fresh));
    return sale.accountId;
  };
  const recovered = await make();
  await asAdmin(() => db.query(`update public.accounts set status = 'sold' where id = $1`, [recovered]));
  check(Boolean(await banOf(recovered)), "salvar a ficha como vendida mantém em observação");
  await asAdmin(() => db.query(`update public.accounts set status = 'available' where id = $1`, [recovered]));
  check(!(await banOf(recovered)), "voltar para Disponível tira da observação");
  const removed = await make();
  await as("anon", null, async () => {
    check((await errorOf(() => db.query(`select * from public.account_bans`))).includes("permission denied"), "visitante não vê as banidas");
    check((await errorOf(() => swapBanned(removed, recovered))).includes("permission denied"), "visitante não troca");
  });
  await as("authenticated", HELPER_ID, async () => {
    check((await errorOf(() => swapBanned(removed, recovered))).includes("forbidden"), "ajudante sem Pedidos não troca");
    check((await errorOf(() => db.query(`insert into public.account_bans (account_id) values ($1)`, [recovered]))).includes("permission denied"), "ninguém grava na lista por fora");
  });
  await asAdmin(() => db.query(`delete from public.account_bans where account_id = $1`, [removed]));
  check(!(await banOf(removed)) && (await statusOf(removed)) === "sold", "tirar das banidas deixa como vendida");
}

await setup();
await swapFromAccounts();
await fromOrders();
await leaving();
console.log(failures === 0 ? "\ntudo ok" : `\n${failures} falha(s)`);
process.exit(failures === 0 ? 0 : 1);
