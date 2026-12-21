// Testa a encomenda (migration preorders) num Postgres em memória: faixas da tabela de preços sem estoque, interruptor,
// limite de 2 por tipo, prazo de 20 dias a partir do pagamento, a primeira conta que bate vai para a encomenda mais
// antiga, entrega só com conta, reembolso com volta ao estoque passa a conta para o próximo, aviso de prazo vencido e
// nada aberto para o anon além do site. Uso: npm run db:test:preorders
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");
const ADMIN_ID = "00000000-0000-0000-0000-00000000a001";
const ADMIN_SESSION = "00000000-0000-0000-0000-00000000b001";

const db = new PGlite({ extensions: { pgcrypto } });
let failures = 0;
let consent = [];
let ipCounter = 0;

function check(condition, message) {
  if (condition) console.log(`  ok  ${message}`);
  else {
    failures += 1;
    console.error(`  FALHOU  ${message}`);
  }
}

async function as(role, fn) {
  ipCounter += 1;
  const claims = role === "authenticated" ? JSON.stringify({ sub: ADMIN_ID, aal: "aal1", session_id: ADMIN_SESSION }) : "";
  await db.exec("reset role;");
  await db.query(
    `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false), set_config('request.headers', $3, false)`,
    [role === "authenticated" ? ADMIN_ID : "", claims, JSON.stringify({ "cf-connecting-ip": `10.9.${Math.floor(ipCounter / 250)}.${ipCounter % 250}` })],
  );
  await db.exec(`set role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role;");
  }
}

async function errorOf(fn) {
  try {
    await fn();
    return "";
  } catch (error) {
    return String(error.message ?? error);
  }
}

function cpfFrom(base) {
  const digits = base.split("").map(Number);
  for (const length of [9, 10]) {
    const total = digits.slice(0, length).reduce((sum, digit, index) => sum + digit * (length + 1 - index), 0);
    digits.push(total % 11 < 2 ? 0 : 11 - (total % 11));
  }
  return digits.join("");
}

let buyers = 0;
function newBuyer() {
  buyers += 1;
  const n = String(buyers).padStart(2, "0");
  return { whatsapp: `8497777${n}${n}`.slice(0, 11), document: cpfFrom(`4${n}${n}1122`.slice(0, 9)) };
}

let accounts = 0;
async function newAccount(followers, { platform = "tiktok", status = "available", stats = '{"likes": 10, "following": 0}' } = {}) {
  accounts += 1;
  const slug = `conta-${accounts}`;
  const row = await db.query(
    `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats, status)
     values ($1, $2::public.platform, 'Conta Teste', '@' || $1, $3, 99900, $4::jsonb, $5::public.account_status) returning id, handle`,
    [slug, platform, followers, stats, status],
  );
  return row.rows[0];
}

function preorder(buyer, category, minFollowers, { method = "pix", firstPart = null } = {}) {
  const [terms, privacy] = consent;
  return as("anon", () =>
    db.query(
      `select public.place_preorder(p_category => $1, p_min_followers => $2, p_name => 'Cliente Encomenda', p_whatsapp => $3,
         p_document => $4, p_payment_method => $5::public.payment_method, p_terms_version => $6, p_terms_sha256 => $7,
         p_privacy_version => $8, p_privacy_sha256 => $9, p_source => 'instagram', p_referred_by => null,
         p_first_part_cents => $10::integer, p_installments => null::integer) as data`,
      [category, minFollowers, buyer.whatsapp, buyer.document, method, terms.version, terms.sha256, privacy.version, privacy.sha256, firstPart],
    ),
  ).then((r) => r.rows[0].data);
}

const options = () => as("anon", () => db.query(`select * from public.preorder_options()`)).then((r) => r.rows);
const orderRow = (code) => db.query(`select * from public.orders where code = $1`, [code]).then((r) => r.rows[0]);
const accountRow = (id) => db.query(`select * from public.accounts where id = $1`, [id]).then((r) => r.rows[0]);
const setStatus = (code, status) => db.query(`update public.orders set status = $2 where code = $1`, [code, status]);
const setEnabled = (on) => db.query(`update public.store_settings set preorders_enabled = $1`, [on]);
const notificationsAbout = (code) =>
  db.query(`select title, body from public.notifications where title like '%' || $1 || '%' order by created_at`, [code]).then((r) => r.rows);

async function setup() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into public.store_settings (id) values (true) on conflict (id) do nothing;
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into auth.sessions (id, user_id) values ('${ADMIN_SESSION}', '${ADMIN_ID}');
    insert into public.account_pricing_rules (platform, category, min_followers, price_cents) values
      ('tiktok', 'shop_full', 2000, 52000),
      ('tiktok', 'shop_full', 10000, 80000),
      ('instagram', 'instagram', 0, 30000);
    insert into public.account_pricing_rules (platform, category, min_followers, price_cents, active) values
      ('tiktok', 'shop_pilot', 1000, 42000, false);
  `);
  const latest = async (slug) =>
    (await db.query(`select version, sha256 from public.legal_documents where slug = $1 order by published_at desc, version desc limit 1`, [slug])).rows[0];
  consent = [await latest("terms"), await latest("privacy")];
  const registered = await db.query(`select 1 from supabase_migrations.schema_migrations where version = '20270226120000'`);
  check(registered.rows.length === 1, "migration registrada em schema_migrations");
}

async function offer() {
  console.log("\no que o site oferece");
  check((await options()).length === 0, "desligada (padrão): o site não oferece nada");
  const buyer = newBuyer();
  check((await errorOf(() => preorder(buyer, "instagram", 0))).includes("preorders_disabled"), "desligada: registrar recusa");

  await setEnabled(true);
  await newAccount(3000);
  const rows = await options();
  const keys = rows.map((row) => `${row.category}:${row.min_followers}`);
  check(!keys.includes("shop_full:2000"), "faixa com conta no estoque (3 mil seguidores) não aparece");
  check(keys.includes("shop_full:10000") && keys.includes("instagram:0"), "faixas esgotadas aparecem");
  check(!keys.includes("shop_pilot:1000"), "faixa desligada na tabela de preços não aparece");
  const top = rows.find((row) => row.category === "shop_full" && row.min_followers === 10000);
  check(top.max_followers === null && top.price_cents === 80000 && top.open_slots === 2, "faixa do topo: sem máximo, preço da tabela, 2 vagas");
  const insta = rows.find((row) => row.category === "instagram");
  check(insta.max_followers === null, "faixa única: sem máximo");

  check((await errorOf(() => preorder(buyer, "shop_full", 2000))).includes("preorder_in_stock"), "faixa com conta no estoque: manda comprar a conta");
  check((await errorOf(() => preorder(buyer, "shop_full", 5000))).includes("preorder_tier_not_found"), "faixa que não existe é recusada");
}

async function queue() {
  console.log("\nfila, pagamento e conta");
  const ana = newBuyer();
  const bia = newBuyer();
  const caio = newBuyer();

  const first = await preorder(ana, "shop_full", 10000);
  check(first.total_cents === 80000 && first.account_id === null, "encomenda nasce sem conta, com o preço da tabela");
  check(first.preorder?.category === "shop_full" && first.preorder.min_followers === 10000, "a página do pedido mostra a faixa");
  check(first.payments.length === 1 && first.payments[0].amount_cents === 80000, "cobrança do valor da faixa");

  const second = await preorder(bia, "shop_full", 10000, { method: "card_pix", firstPart: 30000 });
  check(second.payments.length === 2, "pagamento dividido também vale");
  check((await errorOf(() => preorder(caio, "shop_full", 10000))).includes("preorder_full"), "3ª encomenda do mesmo tipo: sem vaga (limite 2)");
  check((await options()).find((row) => row.min_followers === 10000)?.open_slots === 0, "o site mostra zero vagas");
  check((await preorder(caio, "instagram", 0)).preorder.category === "instagram", "outro tipo tem as próprias vagas");

  await setStatus(first.code, "paid");
  let row = await orderRow(first.code);
  const days = (Date.parse(row.preorder_deadline_at) - Date.now()) / 86_400_000;
  check(days > 19.9 && days <= 20, "paga: prazo de 20 dias a partir do pagamento");
  check((await errorOf(() => setStatus(first.code, "delivered"))).includes("preorder_without_account"), "sem conta não dá para marcar entregue");

  const small = await newAccount(4000);
  row = await orderRow(first.code);
  check(row.account_id === null, "conta de outra faixa (4 mil) não vai para a encomenda de 10 mil+");
  check((await accountRow(small.id)).status === "available", "e continua à venda");

  const arrived = await newAccount(15000);
  row = await orderRow(first.code);
  check(row.account_id === arrived.id && row.account_handle === arrived.handle, "conta nova que bate vai para a encomenda paga mais antiga");
  check(row.preorder_assigned_at !== null, "fica registrado quando a conta chegou");
  const acc = await accountRow(arrived.id);
  check(acc.status === "reserved" && acc.reserved_until === null, "a conta fica separada para o cliente, fora da vitrine");
  check((await notificationsAbout(first.code)).some((n) => n.title.includes("recebeu conta")), "o Jota recebe o aviso para entregar");
  check((await orderRow(second.code)).account_id === null, "encomenda ainda não paga não recebe conta");

  await setStatus(first.code, "delivered");
  check((await accountRow(arrived.id)).status === "sold", "entregue: a conta vira vendida, como numa compra normal");

  const waiting = await newAccount(20000);
  await setStatus(second.code, "paid");
  row = await orderRow(second.code);
  check(row.account_id === waiting.id, "paga com conta que já tinha chegado: recebe na hora");
  return { second, waiting };
}

async function refundAndOverdue({ second, waiting }) {
  console.log("\nreembolso e prazo vencido");
  const dani = newBuyer();
  const third = await preorder(dani, "shop_full", 10000);
  await setStatus(third.code, "paid");
  check((await orderRow(third.code)).account_id === null, "sem conta livre, espera na fila");

  const refunded = await as("authenticated", () => db.query(`select public.refund_order($1, 80000, true, 'cliente desistiu')`, [second.code]));
  check(refunded.rows.length === 1, "o Jota reembolsa com volta ao estoque");
  check((await orderRow(third.code)).account_id === waiting.id, "a conta que voltou vai para o próximo da fila");

  const eva = newBuyer();
  const late = await preorder(eva, "instagram", 0);
  await setStatus(late.code, "paid");
  await db.query(`update public.orders set preorder_deadline_at = now() - interval '1 hour' where code = $1`, [late.code]);
  const sent = (await db.query(`select public.notify_overdue_preorders() as n`)).rows[0].n;
  check(sent === 1, "prazo vencido: um aviso");
  check((await notificationsAbout(late.code)).some((n) => n.title.includes("passou dos 20 dias")), "o aviso fala do prazo");
  check((await db.query(`select public.notify_overdue_preorders() as n`)).rows[0].n === 0, "não repete o aviso");

  check((await options()).find((row) => row.category === "instagram").open_slots === 0, "Instagram sem vaga: a do Caio e a vencida");
  const credited = await as("authenticated", () =>
    db.query(`select * from public.refund_order_to_credit($1, 30000, false, 'virou crédito')`, [late.code]),
  );
  check(credited.rows[0].credit_code?.startsWith("SALDO-"), "prazo vencido: vira crédito na loja");
  const free = (await options()).find((row) => row.category === "instagram");
  check(free.open_slots === 1, "encomenda reembolsada libera a vaga dela");
}

async function access() {
  console.log("\nquem pode o quê");
  for (const fn of ["assign_preorders()", "notify_overdue_preorders()", "preorder_tiers()", "open_preorders_in('tiktok')"]) {
    check((await errorOf(() => as("anon", () => db.query(`select public.${fn}`)))).includes("permission denied"), `anon não chama ${fn}`);
  }
  const before = (await db.query(`select count(*)::int as n from public.orders where preorder_category is not null`)).rows[0].n;
  await setEnabled(false);
  check((await options()).length === 0, "desligar some com a oferta no site");
  const after = (await db.query(`select count(*)::int as n from public.orders where preorder_category is not null`)).rows[0].n;
  check(before === after, "desligar não apaga encomenda nenhuma");
}

try {
  await setup();
  await offer();
  const state = await queue();
  await refundAndOverdue(state);
  await access();
} catch (error) {
  failures += 1;
  console.error("  ERRO", error);
}
console.log(failures === 0 ? "\ntudo certo" : `\n${failures} falha(s)`);
process.exit(failures === 0 ? 0 : 1);
