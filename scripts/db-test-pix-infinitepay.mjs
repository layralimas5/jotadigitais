// Testa a migration pix_via_infinitepay num Postgres em memória: com o C6, a InfinitePay não confirma nem segura parte Pix;
// com a InfinitePay escolhida, confirma e estende a reserva; parte que já abriu o checkout confirma mesmo se o Jota voltar
// para o C6; visitante lê a opção, mas não troca. Uso: npm run db:test:pix-infinitepay
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");

const db = new PGlite({ extensions: { pgcrypto } });
let failures = 0;
let consent = [];

function check(condition, message) {
  if (condition) console.log(`  ok  ${message}`);
  else {
    failures += 1;
    console.error(`  FALHOU  ${message}`);
  }
}

async function asAnon(fn, ip) {
  await db.exec("reset role;");
  await db.query(
    `select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false), set_config('request.headers', $1, false)`,
    [JSON.stringify({ "cf-connecting-ip": ip })],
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

let orders = 0;
/** Pedido de uma conta, pago só no Pix, como o site faz pelo PostgREST. Devolve o id da parte Pix. */
async function pixOrder() {
  orders += 1;
  const n = String(orders).padStart(2, "0");
  const account = await db.query(
    `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
     values ($1, 'tiktok', 'Conta Teste', '@' || $1, 1000, 30000, '{"likes": 10, "following": 0}') returning id`,
    [`conta-pix-${n}`],
  );
  const [terms, privacy] = consent;
  const order = await asAnon(
    () =>
      db.query(
        `select public.place_order(p_account_id => $1, p_name => 'Cliente Teste', p_email => null, p_whatsapp => $2, p_document => $3,
           p_birth_date => null, p_instagram => null, p_city => null, p_state => null, p_payment_method => 'pix',
           p_terms_version => $4, p_terms_sha256 => $5, p_privacy_version => $6, p_privacy_sha256 => $7,
           p_source => 'instagram', p_referred_by => null, p_first_part_cents => null::integer, p_hold_minutes => 120,
           p_installments => null::integer, p_coupon_code => null::text) as data`,
        [account.rows[0].id, `849777700${n}`, cpfFrom(`7${n}${n}4455`.slice(0, 9)), terms.version, terms.sha256, privacy.version, privacy.sha256],
      ),
    `10.9.0.${orders}`,
  );
  const part = await db.query(
    `select p.id from public.order_payments p join public.orders o on o.id = p.order_id where o.code = $1 and p.method = 'pix'`,
    [order.rows[0].data.code],
  );
  return part.rows[0].id;
}

const setProvider = (provider) => db.query(`update public.store_settings set pix_provider = $1`, [provider]);
const confirm = (paymentId, amount = 30000) =>
  db
    .query(`select public.confirm_card_payment($1::uuid, 'nsu-' || $1::text, 'slug-1', $2, null, 'https://recibo.exemplo/1') as ok`, [paymentId, amount])
    .then((r) => r.rows[0].ok);
const extend = (paymentId) => db.query(`select public.extend_card_hold($1) as until`, [paymentId]).then((r) => r.rows[0].until);
const statusOf = (paymentId) => db.query(`select status from public.order_payments where id = $1`, [paymentId]).then((r) => r.rows[0].status);

await db.exec(SUPABASE_STUBS);
for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
await db.exec(`insert into public.store_settings (id) values (true) on conflict (id) do nothing;`);
const latest = async (slug) =>
  (await db.query(`select version, sha256 from public.legal_documents where slug = $1 order by published_at desc, version desc limit 1`, [slug])).rows[0];
consent = [await latest("terms"), await latest("privacy")];

console.log("Pix pela InfinitePay");
const registered = await db.query(`select 1 from supabase_migrations.schema_migrations where version = '20270222120000'`);
check(registered.rows.length === 1, "migration registrada em schema_migrations");
check((await db.query(`select pix_provider from public.store_settings`)).rows[0].pix_provider === "c6", "começa no C6");
check((await errorOf(() => setProvider("nubank"))) !== "", "valor fora de c6/infinitepay é recusado");

const withC6 = await pixOrder();
check((await extend(withC6)) === null, "com o C6, a InfinitePay não estende a reserva de parte Pix");
check((await confirm(withC6)) === false && (await statusOf(withC6)) === "pending", "com o C6, a InfinitePay não confirma parte Pix");

await setProvider("infinitepay");
check((await extend(withC6)) !== null, "com a InfinitePay, abrir o checkout do Pix estende a reserva");
check((await confirm(withC6, 29999)) === false, "valor pago menor que a parte não confirma");
check((await confirm(withC6)) === true && (await statusOf(withC6)) === "paid", "com a InfinitePay, o Pix pago confirma a parte");
const order = await db.query(`select o.status from public.orders o join public.order_payments p on p.order_id = o.id where p.id = $1`, [withC6]);
check(order.rows[0].status !== "awaiting_payment", "o pedido sai de aguardando pagamento");
check((await confirm(withC6)) === true, "confirmar de novo (webhook repetido) responde pago sem mudar nada");

const opened = await pixOrder();
await db.query(`update public.order_payments set checkout_url = 'https://checkout.infinitepay.io/x' where id = $1`, [opened]);
await setProvider("c6");
check((await confirm(opened)) === true, "parte que já abriu o checkout confirma mesmo depois de voltar para o C6");

const anonRead = await asAnon(() => db.query(`select pix_provider from public.store_settings`), "10.9.1.1");
check(anonRead.rows[0]?.pix_provider === "c6", "visitante lê quem recebe o Pix");
await asAnon(() => db.query(`update public.store_settings set pix_provider = 'infinitepay'`), "10.9.1.1").catch(() => undefined);
check((await db.query(`select pix_provider from public.store_settings`)).rows[0].pix_provider === "c6", "visitante não troca quem recebe o Pix");
const anonCall = await errorOf(() => asAnon(() => db.query(`select public.pix_via_infinitepay()`), "10.9.1.1"));
check(anonCall !== "", "visitante não chama pix_via_infinitepay()");

if (failures > 0) {
  console.error(`\n${failures} verificação(ões) falharam.`);
  process.exit(1);
}
console.log("\nTudo certo.");
