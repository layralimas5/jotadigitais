// Testa a trava do cupom próprio (migration own_affiliate_coupon) num Postgres em memória: o afiliado não usa o
// próprio cupom (mesmo CPF ou mesmo WhatsApp, com ou sem o nono dígito, também no carrinho), outro cliente usa
// normalmente, o código de saldo do afiliado continua valendo para ele e a comissão de compra própria pelo WhatsApp
// nasce cancelada.
// Uso: npm run db:test:own-coupon
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");
const AFFILIATE_ID = "00000000-0000-0000-0000-0000000af001";
const AFFILIATE_USER_ID = "00000000-0000-0000-0000-0000000af101";
const AFFILIATE_WHATSAPP = "84991234567";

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

async function asAnon(fn) {
  ipCounter += 1;
  await db.exec("reset role;");
  await db.query(
    `select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false), set_config('request.headers', $1, false)`,
    [JSON.stringify({ "cf-connecting-ip": `10.9.${Math.floor(ipCounter / 250)}.${ipCounter % 250}` })],
  );
  await db.exec("set role anon;");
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
    return String(error.message);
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

const AFFILIATE_CPF = cpfFrom("529982247");
const STRANGER_CPF = cpfFrom("111444777");

let accounts = 0;
async function newAccount(price) {
  accounts += 1;
  const slug = `conta-${accounts}`;
  const row = await db.query(
    `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
     values ($1, 'tiktok', 'Conta Teste', '@' || $1, 1000, $2, '{"likes": 10, "following": 0}') returning id`,
    [slug, price],
  );
  return row.rows[0].id;
}

async function placeOrder(buyer, coupon) {
  const accountId = await newAccount(50000);
  const [terms, privacy] = consent;
  return asAnon(() =>
    db.query(
      `select public.place_order(p_account_id => $1, p_name => 'Cliente', p_email => null, p_whatsapp => $2, p_document => $3,
         p_birth_date => null, p_instagram => null, p_city => null, p_state => null, p_payment_method => 'pix',
         p_terms_version => $4, p_terms_sha256 => $5, p_privacy_version => $6, p_privacy_sha256 => $7,
         p_source => 'instagram', p_referred_by => null, p_first_part_cents => null::integer, p_hold_minutes => 120,
         p_installments => null::integer, p_coupon_code => $8::text) as data`,
      [accountId, buyer.whatsapp, buyer.document, terms.version, terms.sha256, privacy.version, privacy.sha256, coupon],
    ),
  ).then((r) => r.rows[0].data);
}

async function placeCart(buyer, coupon) {
  const ids = [await newAccount(40000), await newAccount(30000)];
  const [terms, privacy] = consent;
  return asAnon(() =>
    db.query(
      `select public.place_cart_order(p_account_ids => $1::uuid[], p_name => 'Cliente', p_whatsapp => $2, p_document => $3,
         p_payment_method => 'pix', p_terms_version => $4, p_terms_sha256 => $5, p_privacy_version => $6, p_privacy_sha256 => $7,
         p_source => 'instagram', p_referred_by => null, p_first_part_cents => null::integer, p_installments => null::integer,
         p_coupon_code => $8::text) as data`,
      [ids, buyer.whatsapp, buyer.document, terms.version, terms.sha256, privacy.version, privacy.sha256, coupon],
    ),
  ).then((r) => r.rows[0].data);
}

const cancel = (code) => db.query(`update public.orders set status = 'canceled' where code = $1 or cart_code = $1`, [code]);
const openOrders = () => db.query(`select count(*)::int as n from public.orders`).then((r) => r.rows[0].n);

async function setup() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into auth.users (id, email) values ('${AFFILIATE_USER_ID}', 'afiliada@exemplo.com');
    insert into public.affiliates (id, user_id, code, name, email, whatsapp, document, status, terms_accepted_at, terms_sha256)
      values ('${AFFILIATE_ID}', '${AFFILIATE_USER_ID}', 'thais', 'Thais', 'afiliada@exemplo.com', '${AFFILIATE_WHATSAPP}', '${AFFILIATE_CPF}', 'approved', now(), repeat('a', 64));
    insert into public.coupons (code, kind, value, affiliate_id) values ('THAIS10', 'percent', 10, '${AFFILIATE_ID}');
    insert into public.coupons (code, kind, value, affiliate_balance_of, max_uses) values ('SALDOTHAIS', 'fixed', 5000, '${AFFILIATE_ID}', 1);
    insert into public.coupons (code, kind, value) values ('LOJA10', 'percent', 10);
    update public.affiliate_program set enabled = true;
  `);
  const latest = async (slug) =>
    (await db.query(`select version, sha256 from public.legal_documents where slug = $1 order by published_at desc, version desc limit 1`, [slug])).rows[0];
  consent = [await latest("terms"), await latest("privacy")];
  const registered = await db.query(`select 1 from supabase_migrations.schema_migrations where version = '20270214120000'`);
  check(registered.rows.length === 1, "migration registrada em schema_migrations");
}

async function blocksOwnCoupon() {
  console.log("\ncupom próprio");
  const before = await openOrders();
  const sameCpf = await errorOf(() => placeOrder({ whatsapp: "11988887777", document: AFFILIATE_CPF }, "THAIS10"));
  check(sameCpf.includes("coupon_own_affiliate"), "mesmo CPF do afiliado: cupom recusado");
  const sameWhatsapp = await errorOf(() => placeOrder({ whatsapp: "(84) 9123-4567", document: STRANGER_CPF }, "thais10"));
  check(sameWhatsapp.includes("coupon_own_affiliate"), "mesmo WhatsApp sem o nono dígito e outro CPF: cupom recusado");
  const cart = await errorOf(() => placeCart({ whatsapp: AFFILIATE_WHATSAPP, document: STRANGER_CPF }, "THAIS10"));
  check(cart.includes("coupon_own_affiliate"), "carrinho do próprio afiliado: cupom recusado");
  check((await openOrders()) === before, "a recusa desfaz o pedido inteiro (nenhuma conta fica reservada)");

  const own = await placeOrder({ whatsapp: AFFILIATE_WHATSAPP, document: AFFILIATE_CPF }, null);
  check(own.total_cents === 50000, "o afiliado compra sem cupom normalmente");
  await cancel(own.code);
  const store = await placeOrder({ whatsapp: AFFILIATE_WHATSAPP, document: AFFILIATE_CPF }, "LOJA10");
  check(store.discount_cents === 5000, "cupom da loja (sem afiliado) vale para o afiliado");
  await cancel(store.code);
  const balance = await placeOrder({ whatsapp: AFFILIATE_WHATSAPP, document: AFFILIATE_CPF }, "SALDOTHAIS");
  check(balance.discount_cents === 5000, "o código de saldo do afiliado continua valendo para ele");
  await cancel(balance.code);
}

async function strangerUsesCoupon() {
  console.log("\noutro cliente");
  const order = await placeOrder({ whatsapp: "21977776666", document: STRANGER_CPF }, "THAIS10");
  check(order.discount_cents === 5000 && order.total_cents === 45000, "cliente com outro CPF e WhatsApp usa o cupom (10%)");
  const cart = await placeCart({ whatsapp: "21977776666", document: STRANGER_CPF }, "THAIS10");
  check(cart.discount_cents > 0, "carrinho de outro cliente com o cupom é registrado com desconto");
  await cancel(cart.code);
  await db.query(`update public.orders set status = 'paid' where code = $1`, [order.code]);
  const commission = await db.query(`select status from public.affiliate_commissions where order_code = $1`, [order.code]);
  check(commission.rows[0]?.status === "pending", "a venda de outro cliente gera comissão normal");
}

async function selfPurchaseByWhatsapp() {
  console.log("\ncomissão de compra própria");
  const accountId = await newAccount(50000);
  await db.query(`update public.accounts set affiliate_enabled = true where id = $1`, [accountId]);
  const [terms, privacy] = consent;
  const order = await asAnon(() =>
    db.query(
      `select public.place_order(p_account_id => $1, p_name => 'Cliente', p_email => null, p_whatsapp => $2, p_document => $3,
         p_birth_date => null, p_instagram => null, p_city => null, p_state => null, p_payment_method => 'pix',
         p_terms_version => $4, p_terms_sha256 => $5, p_privacy_version => $6, p_privacy_sha256 => $7,
         p_source => 'instagram', p_referred_by => null, p_first_part_cents => null::integer, p_hold_minutes => 120,
         p_installments => null::integer, p_coupon_code => null::text) as data`,
      [accountId, `5584${AFFILIATE_WHATSAPP.slice(2)}`, STRANGER_CPF, terms.version, terms.sha256, privacy.version, privacy.sha256],
    ),
  ).then((r) => r.rows[0].data);
  await db.query(`update public.orders set affiliate_id = $2 where code = $1`, [order.code, AFFILIATE_ID]);
  await db.query(`update public.orders set status = 'paid' where code = $1`, [order.code]);
  const commission = await db.query(`select status, canceled_reason from public.affiliate_commissions where order_code = $1`, [order.code]);
  check(commission.rows[0]?.status === "canceled" && commission.rows[0]?.canceled_reason === "self_purchase", "compra pelo link com o WhatsApp do afiliado: comissão cancelada");

  const fns = await db.query(
    `select has_function_privilege('anon', 'public.is_own_affiliate_coupon(uuid, text, text)', 'execute') as own,
            has_function_privilege('anon', 'public.is_affiliate_buyer(public.affiliates, text, text)', 'execute') as buyer`,
  );
  check(!fns.rows[0].own && !fns.rows[0].buyer, "anon não chama as funções novas");
}

await setup();
await blocksOwnCoupon();
await strangerUsesCoupon();
await selfPurchaseByWhatsapp();
console.log(failures === 0 ? "\ntudo ok" : `\n${failures} falha(s)`);
process.exit(failures === 0 ? 0 : 1);
