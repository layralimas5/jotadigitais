// Testa o cashback do cartão fidelidade (migration loyalty_cashback) num Postgres em memória: a 1ª compra não ganha,
// a 2ª ganha 5%, o saldo só libera depois da garantia, vale 45 dias, abate no checkout (com cupom, no carrinho e no
// pagamento dividido), volta quando o pedido cancela, exige o WhatsApp do dono, fica guardado quando o cliente pede e não
// abre nada para o anon.
// Uso: npm run db:test:loyalty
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

/** Anônimo vem de um IP novo a cada chamada: os limites por IP do checkout não entram no teste. */
async function as(role, fn, headers = {}) {
  ipCounter += 1;
  const claims = role === "authenticated" ? JSON.stringify({ sub: ADMIN_ID, aal: "aal1", session_id: ADMIN_SESSION }) : "";
  await db.exec("reset role;");
  await db.query(
    `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false), set_config('request.headers', $3, false)`,
    [role === "authenticated" ? ADMIN_ID : "", claims, JSON.stringify({ "cf-connecting-ip": `10.7.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`, ...headers })],
  );
  await db.exec(`set role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role;");
  }
}

async function rejects(fn, pattern) {
  try {
    await fn();
    return false;
  } catch (error) {
    return pattern.test(String(error.message));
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

function placeOrder(buyer, price, { coupon = null, method = "pix", firstPart = null, keep = null } = {}) {
  const [terms, privacy] = consent;
  return newAccount(price).then((accountId) =>
    as("anon", () =>
      db.query(
        `select public.place_order(p_account_id => $1, p_name => 'Cliente Fiel', p_email => null, p_whatsapp => $2, p_document => $3,
           p_birth_date => null, p_instagram => null, p_city => null, p_state => null, p_payment_method => $8::public.payment_method,
           p_terms_version => $4, p_terms_sha256 => $5, p_privacy_version => $6, p_privacy_sha256 => $7,
           p_source => 'instagram', p_referred_by => null, p_first_part_cents => $9::integer, p_hold_minutes => 120,
           p_installments => null::integer, p_coupon_code => $10::text) as data`,
        [accountId, buyer.whatsapp, buyer.document, terms.version, terms.sha256, privacy.version, privacy.sha256, method, firstPart, coupon],
      ),
      keep === null ? {} : { "x-loyalty-keep": keep },
    ).then((r) => r.rows[0].data),
  );
}

async function placeCart(buyer, prices, { keep = null } = {}) {
  const ids = [];
  for (const price of prices) ids.push(await newAccount(price));
  const [terms, privacy] = consent;
  return as("anon", () =>
    db.query(
      `select public.place_cart_order(p_account_ids => $1::uuid[], p_name => 'Cliente Fiel', p_whatsapp => $2, p_document => $3,
         p_payment_method => 'pix', p_terms_version => $4, p_terms_sha256 => $5, p_privacy_version => $6, p_privacy_sha256 => $7,
         p_source => 'instagram', p_referred_by => null, p_first_part_cents => null::integer, p_installments => null::integer,
         p_coupon_code => null::text) as data`,
      [ids, buyer.whatsapp, buyer.document, terms.version, terms.sha256, privacy.version, privacy.sha256],
    ),
    keep === null ? {} : { "x-loyalty-keep": keep },
  ).then((r) => r.rows[0].data);
}

const setStatus = (code, status) => db.query(`update public.orders set status = $2 where code = $1 or cart_code = $1`, [code, status]);

/** Pago e entregue há `days` dias (a garantia conta da entrega). */
async function deliver(code, days) {
  await setStatus(code, "paid");
  await setStatus(code, "delivered");
  await db.query(
    `update public.orders set delivered_at = now() - make_interval(days => $2), created_at = now() - make_interval(days => $2)
     where code = $1 or cart_code = $1`,
    [code, days],
  );
}

const walletOf = (buyer) =>
  db
    .query(`select * from public.loyalty_wallet((select customer_document_hash from public.orders where customer_document_hash = public.hash_pii($1) limit 1))`, [buyer.document])
    .then((r) => r.rows[0]);

const orderRow = (code) => db.query(`select * from public.orders where code = $1`, [code]).then((r) => r.rows[0]);
const paymentsOf = (code) =>
  db.query(`select p.* from public.order_payments p join public.orders o on o.id = p.order_id where o.code = $1 order by p.position`, [code]).then((r) => r.rows);

let buyers = 0;
function newBuyer() {
  buyers += 1;
  const n = String(buyers).padStart(2, "0");
  return { whatsapp: `8498888${n}${n}`.slice(0, 11), document: cpfFrom(`3${n}${n}5566`.slice(0, 9)) };
}

async function setup() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into auth.sessions (id, user_id) values ('${ADMIN_SESSION}', '${ADMIN_ID}');
    insert into public.coupons (code, kind, value) values ('AFILIADO10', 'percent', 10);
  `);
  const latest = async (slug) =>
    (await db.query(`select version, sha256 from public.legal_documents where slug = $1 order by published_at desc, version desc limit 1`, [slug])).rows[0];
  consent = [await latest("terms"), await latest("privacy")];
  const registered = await db.query(`select 1 from supabase_migrations.schema_migrations where version in ('20270211120000', '20270225120000')`);
  check(registered.rows.length === 2, "migrations registradas em schema_migrations");
}

async function earnAndRelease() {
  console.log("\nganhar e liberar");
  const maria = newBuyer();
  const first = await placeOrder(maria, 30000);
  await deliver(first.code, 30);
  let wallet = await walletOf(maria);
  check(wallet.available_cents === 0 && wallet.pending_cents === 0, "1ª compra paga não gera cashback");

  const second = await placeOrder(maria, 40000);
  await setStatus(second.code, "paid");
  wallet = await walletOf(maria);
  check(wallet.pending_cents === 2000 && wallet.available_cents === 0, "2ª compra paga: 5% (R$ 20,00) a liberar, nada disponível");

  await setStatus(second.code, "delivered");
  wallet = await walletOf(maria);
  const days = (Date.parse(wallet.next_release_at) - Date.now()) / 86_400_000;
  check(wallet.pending_cents === 2000 && days > 6.9 && days <= 7, "entregue: libera quando a garantia de 7 dias (store_settings) acaba");

  await db.query(`update public.store_settings set guarantee_days = 10`);
  wallet = await walletOf(maria);
  check((Date.parse(wallet.next_release_at) - Date.now()) / 86_400_000 > 9.9, "a liberação segue o prazo de garantia da aba Site");
  await db.query(`update public.store_settings set guarantee_days = 7`);

  await db.query(`update public.orders set delivered_at = now() - interval '8 days' where code = $1`, [second.code]);
  wallet = await walletOf(maria);
  const left = (Date.parse(wallet.next_expiry_at) - Date.now()) / 86_400_000;
  check(wallet.available_cents === 2000 && wallet.pending_cents === 0, "garantia passou: R$ 20,00 disponíveis");
  check(left > 43.9 && left <= 44, "o saldo vale 45 dias a partir da liberação");
  return maria;
}

async function spend(maria) {
  console.log("\nusar no checkout");
  const stranger = { ...maria, whatsapp: "84977776666" };
  const other = await placeOrder(stranger, 50000);
  check(other.loyalty_credit_cents === 0 && other.total_cents === 50000, "mesmo CPF com outro WhatsApp: o saldo não é usado");
  await setStatus(other.code, "canceled");

  const withCoupon = await placeOrder(maria, 50000, { coupon: "AFILIADO10" });
  check(withCoupon.discount_cents === 5000, "o cupom do afiliado desconta primeiro (10%)");
  check(withCoupon.loyalty_credit_cents === 2000 && withCoupon.total_cents === 43000, "o saldo junta com o cupom: 500 - 50 - 20 = R$ 430,00");
  const [payment] = await paymentsOf(withCoupon.code);
  check(payment.amount_cents === 43000, "a cobrança já nasce com o saldo abatido");
  let wallet = await walletOf(maria);
  check(wallet.available_cents === 0 && wallet.used_cents === 2000, "o saldo usado sai da carteira enquanto o pedido está aberto");

  const twice = await placeOrder(maria, 50000);
  check(twice.loyalty_credit_cents === 0, "outro pedido ao mesmo tempo não usa o mesmo saldo");
  await setStatus(twice.code, "canceled");

  await setStatus(withCoupon.code, "canceled");
  wallet = await walletOf(maria);
  check(wallet.available_cents === 2000 && wallet.used_cents === 0, "pedido cancelado (reserva vencida) devolve o saldo");

  const small = await placeOrder(maria, 1500);
  check(small.loyalty_credit_cents === 1000 && small.total_cents === 500, "conta barata: o pedido não fica abaixo de R$ 5,00");
  wallet = await walletOf(maria);
  check(wallet.available_cents === 1000, "o que não coube fica para a próxima");
  await setStatus(small.code, "canceled");

  const split = await placeOrder(maria, 2000, { method: "card_pix", firstPart: 1500 });
  check(split.loyalty_credit_cents === 0 && split.total_cents === 2000, "pagamento dividido: o saldo não quebra a 2ª parte");
  await setStatus(split.code, "canceled");

  const kept = await placeOrder(maria, 50000, { keep: "1" });
  check(kept.loyalty_credit_cents === 0 && kept.total_cents === 50000, "guardar o saldo: o pedido não abate nada");
  wallet = await walletOf(maria);
  check(wallet.available_cents === 2000 && wallet.used_cents === 0, "guardar o saldo: ele continua inteiro na carteira");
  await setStatus(kept.code, "canceled");
  const odd = await placeOrder(maria, 50000, { keep: "sim" });
  check(odd.loyalty_credit_cents === 2000, "cabeçalho com outro valor não guarda: o saldo é usado como antes");
  await setStatus(odd.code, "canceled");

  const paid = await placeOrder(maria, 50000);
  check(paid.loyalty_credit_cents === 2000 && paid.total_cents === 48000, "compra paga com saldo");
  await setStatus(paid.code, "paid");
  wallet = await walletOf(maria);
  check(wallet.available_cents === 0 && wallet.pending_cents === 2400, "compra paga com saldo também ganha 5% do que foi pago (R$ 24,00)");
}

async function cartAndRetroactive() {
  console.log("\ncarrinho, reembolso e compras antigas");
  const joao = newBuyer();
  const old1 = await placeOrder(joao, 20000);
  await deliver(old1.code, 120);
  const old2 = await placeOrder(joao, 60000);
  await deliver(old2.code, 60);
  let wallet = await walletOf(joao);
  check(wallet.expired_cents === 3000 && wallet.available_cents === 0, "compra antiga cujo saldo passou dos 45 dias nasce vencida");

  const recent = await placeOrder(joao, 80000);
  await deliver(recent.code, 20);
  wallet = await walletOf(joao);
  check(wallet.available_cents === 4000, "compra antiga ainda dentro do prazo gera saldo (quem comprou antes também ganha)");

  const keptCart = await placeCart(joao, [30000, 20000], { keep: "1" });
  check(
    keptCart.loyalty_credit_cents === 0 && keptCart.cart_items.every((item) => item.loyalty_credit_cents === 0),
    "carrinho com o saldo guardado: nenhuma conta abate",
  );
  await setStatus(keptCart.code, "canceled");

  const cart = await placeCart(joao, [30000, 20000]);
  const items = cart.cart_items;
  const sum = items.reduce((total, item) => total + item.loyalty_credit_cents, 0);
  check(sum === 4000 && cart.loyalty_credit_cents > 0, "carrinho: o saldo é repartido pelas contas e a página do pedido mostra");
  const [payment] = await paymentsOf(cart.code);
  check(payment.amount_cents === 46000, "carrinho: a cobrança do principal leva a soma com o saldo abatido");
  await setStatus(cart.code, "canceled");

  await db.query(`update public.orders set refunded_at = now() where code = $1`, [recent.code]);
  wallet = await walletOf(joao);
  check(wallet.available_cents === 0, "venda reembolsada não deixa saldo");
}

async function access() {
  console.log("\nquem pode ver");
  check(await rejects(() => as("anon", () => db.query(`select * from public.loyalty_wallet('x')`)), /permission denied/), "anon não lê carteira");
  check(await rejects(() => as("anon", () => db.query(`select public.apply_loyalty_credit('JD-X', null)`)), /permission denied/), "anon não chama apply_loyalty_credit");
  check(await rejects(() => as("anon", () => db.query(`select * from public.list_loyalty_wallets()`)), /permission denied/), "anon não lista carteiras");
  check(await rejects(() => as("anon", () => db.query(`select * from public.loyalty_lots('x')`)), /permission denied/), "anon não lê lotes");
  const rows = (await as("authenticated", () => db.query(`select * from public.list_loyalty_wallets()`))).rows;
  check(rows.length >= 2 && rows.every((row) => Array.isArray(row.order_codes) && row.order_codes.length > 0), "o Jota lista o saldo por cliente, ligado pelos pedidos");
  const templates = await as("authenticated", () =>
    db.query(`insert into public.message_templates (key, body) values ('loyalty_credit', 'Oi {nome}') on conflict (key) do update set body = excluded.body returning key`),
  );
  check(templates.rows[0]?.key === "loyalty_credit", "modelo de mensagem loyalty_credit aceito pelo banco");
}

await setup();
const maria = await earnAndRelease();
await spend(maria);
await cartAndRetroactive();
await access();

if (failures > 0) {
  console.error(`\n${failures} teste(s) falharam`);
  process.exit(1);
}
console.log("\ntudo certo");
