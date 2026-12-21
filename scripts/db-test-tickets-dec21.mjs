// Testa as migrations dos chamados de 21/12 num Postgres em memória: o "Quem indicou?" com nome parecido credita
// sozinho só quando não há dúvida, "Conta banida" trava a comissão e resolve com dinheiro, saldo ou outra conta, e a
// lixeira só lista foto de conta que ninguém usa.
// Uso: npm run db:test:tickets-dec21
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

async function similarNames() {
  console.log("\nnome parecido");
  // Escritos que os clientes usaram de verdade entre 04 e 19/12.
  const cases = [
    ["Thaís Favelo", THAIS], ["Thais Favaro", THAIS], ["THAIS FAVORO", THAIS], ["Thais Fevero", THAIS], ["@athaisfavaro", THAIS],
    ["Thays", THAIS], ["Tais Do Shop Pro", THAIS], ["Curso Thalis", THAIS], ["Gimenna Souza", JUAN], ["Gimena de Souza", JUAN],
    ["Patrícia Do Vértice", PATRICIA], ["@thaisfavero", THAIS],
    ["Dani E Thaís", null], ["João Victor", null], ["Jota", null], ["Amanda", null], ["Amandaa", null], ["Mariana Nacif", null],
    ["Juliana Martins", null], ["Tatiane Monteiro Gabionetta", null], ["Lannamurielly_", null], ["Shop Pro", null], ["lu", null],
    ["Não Lembro", null], ["Insta", null], ["", null],
  ];
  for (const [typed, expected] of cases) {
    const { id } = await one(`select public.referral_affiliate_for($1) as id`, [typed]);
    const name = expected ? AFFILIATES.find(([a]) => a === expected)[2] : "fica para conferir";
    check(id === expected, `${JSON.stringify(typed)} -> ${name}`);
  }
  const typo = await paidOrder({ referredBy: "Thais Favaro" });
  check((await commissionOf(typo.code))?.status === "pending", "nome com erro de digitação gera comissão sozinho");
}

async function banned() {
  console.log("\nconta banida");
  const money = await paidOrder({ referredBy: "Thais Favero", delivered: true });
  await as("authenticated", ADMIN_ID, () => ban(money.code, "money", 50000, null, "TikTok baniu"));
  const moneyOrder = await orderOf(money.code);
  check(moneyOrder.ban_resolution === "money" && moneyOrder.banned_account_handle === moneyOrder.account_handle, "pedido marca a conta banida");
  check(moneyOrder.refunded_at !== null && moneyOrder.refund_amount_cents === 50000, "dinheiro devolvido como no Reembolsar");
  const expense = await one(`select amount_cents, category from public.expenses where description = $1`, [`Reembolso do pedido ${money.code}`]);
  check(expense?.amount_cents === 50000 && expense.category === "refund", "o valor entra em Reembolsos");
  const moneyCommission = await commissionOf(money.code);
  check(moneyCommission.status === "canceled" && moneyCommission.canceled_reason === "account_banned", "comissão cancelada por conta banida");
  check((await statusOf(money.accountId)) === "sold", "conta banida não volta para a vitrine");
  check((await as("authenticated", ADMIN_ID, () => errorOf(() => ban(money.code, "money", 100)))).includes("ban_not_allowed"), "não marca duas vezes");

  const credit = await paidOrder();
  const creditResult = await as("authenticated", ADMIN_ID, () => ban(credit.code, "credit", 50000));
  check(/^SALDO-/.test(creditResult.credit_code ?? ""), "saldo devolve o código do cupom");
  check((await statusOf(credit.accountId)) === "sold", "pedido pago e não entregue: a conta banida sai da reserva");

  const swap = await paidOrder({ referredBy: "Thais Favero", delivered: true });
  const replacement = await newAccount();
  const revenuesBefore = (await one(`select count(*)::int as n from public.revenues`)).n;
  await as("authenticated", ADMIN_ID, () => ban(swap.code, "replacement", null, replacement));
  const swapOrder = await orderOf(swap.code);
  check(swapOrder.account_id === replacement && swapOrder.banned_account_handle !== swapOrder.account_handle, "pedido passa para a conta nova e guarda a banida");
  check(swapOrder.refunded_at === null && swapOrder.status === "delivered", "troca não conta como reembolso");
  check((await statusOf(replacement)) === "sold" && (await statusOf(swap.accountId)) === "sold", "nova vendida, banida fora da vitrine");
  check((await commissionOf(swap.code)).canceled_reason === "account_banned", "troca também trava a comissão");
  check((await one(`select count(*)::int as n from public.revenues`)).n === revenuesBefore, "troca não lança receita");

  const busy = await paidOrder();
  const { accountId: taken } = await paidOrder();
  const busyError = await as("authenticated", ADMIN_ID, () => errorOf(() => ban(busy.code, "replacement", null, taken)));
  check(busyError.includes("account_unavailable") && (await orderOf(busy.code)).banned_at === null, "conta nova ocupada: nada muda");
  check((await as("authenticated", ADMIN_ID, () => errorOf(() => ban(busy.code, "outro", 100)))).includes("invalid_resolution"), "resolução inválida é recusada");
  check((await as("authenticated", HELPER_ID, () => errorOf(() => ban(busy.code, "money", 100)))).includes("forbidden"), "ajudante sem Pedidos não marca");
  check((await as("anon", null, () => errorOf(() => ban(busy.code, "money", 100)))).includes("permission denied"), "visitante não marca");
}

async function trash() {
  console.log("\nlixeira");
  await db.exec(`alter table storage.objects add column metadata jsonb, add column created_at timestamptz default now();`);
  const used = await newAccount();
  await db.query(`update public.accounts set images = array['https://x.supabase.co/storage/v1/object/public/media/accounts/usada.webp'] where id = $1`, [used]);
  await db.exec(`
    insert into storage.objects (bucket_id, name, metadata, created_at) values
      ('media', 'accounts/usada.webp', '{"size": 100}', now() - interval '3 days'),
      ('media', 'accounts/orfa.webp', '{"size": 2048}', now() - interval '3 days'),
      ('media', 'accounts/subindo-agora.webp', '{"size": 50}', now()),
      ('media', 'testimonials/depoimento.webp', '{"size": 70}', now() - interval '3 days'),
      ('support', 'accounts/print.png', '{"size": 70}', now() - interval '3 days');
  `);
  const files = await as("authenticated", ADMIN_ID, () => db.query(`select name, bytes from public.unused_media_files()`));
  check(files.rows.length === 1 && files.rows[0].name === "accounts/orfa.webp" && Number(files.rows[0].bytes) === 2048, "só a foto de conta sem uso e antiga entra na lixeira");
  check((await as("authenticated", HELPER_ID, () => errorOf(() => db.query(`select * from public.unused_media_files()`)))).includes("forbidden"), "ajudante não vê a lixeira");
  check((await as("anon", null, () => errorOf(() => db.query(`select * from public.unused_media_files()`)))).includes("permission denied"), "visitante não vê a lixeira");
}

await setup();
await similarNames();
await banned();
await trash();
console.log(failures === 0 ? "\ntudo ok" : `\n${failures} falha(s)`);
process.exit(failures === 0 ? 0 : 1);
