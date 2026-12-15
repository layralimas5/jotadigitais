// Testa a migration affiliate_custom_code num Postgres em memória: troca do código do link pelo Jota e pelo afiliado,
// código antigo que continua rastreando (link e WhatsApp), colisão recusada, cupom de indicação 0% (só de afiliado),
// pedido com cupom 0% que gera comissão via cupom sem mudar o total, cupom criado pelo próprio afiliado e mensagem
// do WhatsApp que precisa ter "código: {codigo}".
// Uso: npm run db:test:affiliate-code
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");

const ADMIN_ID = "00000000-0000-0000-0000-00000000a001";
const ADMIN_SESSION = "00000000-0000-0000-0000-0000000005a1";
const PAMELA_ID = "00000000-0000-0000-0000-0000000af001";
const PAMELA_USER = "00000000-0000-0000-0000-0000000af101";
const PAMELA_SESSION = "00000000-0000-0000-0000-0000000005b1";
const BRUNO_ID = "00000000-0000-0000-0000-0000000af002";
const BRUNO_USER = "00000000-0000-0000-0000-0000000af102";
const BRUNO_SESSION = "00000000-0000-0000-0000-0000000005b2";

const SESSION_OF = { [ADMIN_ID]: ADMIN_SESSION, [PAMELA_USER]: PAMELA_SESSION, [BRUNO_USER]: BRUNO_SESSION };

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

/** Roda como o usuário (nulo = anon), com um IP novo a cada chamada para o limite por IP não atrapalhar. */
async function as(userId, fn) {
  ipCounter += 1;
  const claims = userId ? JSON.stringify({ sub: userId, aal: "aal1", session_id: SESSION_OF[userId] }) : "";
  await db.exec("reset role;");
  await db.query(
    `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false), set_config('request.headers', $3, false)`,
    [userId ?? "", claims, JSON.stringify({ "cf-connecting-ip": `10.7.${Math.floor(ipCounter / 250)}.${ipCounter % 250}` })],
  );
  await db.exec(userId ? "set role authenticated;" : "set role anon;");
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

const codeOf = async (id) => (await db.query(`select code from public.affiliates where id = $1`, [id])).rows[0].code;
const clicksOf = async (id) => (await db.query(`select count(*)::int as n from public.affiliate_clicks where affiliate_id = $1`, [id])).rows[0].n;
const track = (code) => as(null, () => db.query(`select public.track_affiliate_click($1, null) as data`, [code])).then((r) => r.rows[0].data);
const adminSetCode = (id, code) => as(ADMIN_ID, () => db.query(`select public.admin_set_affiliate_code($1, $2) as code`, [id, code]));
const mySetCode = (user, code) => as(user, () => db.query(`select public.set_my_affiliate_code($1) as code`, [code]));

let accounts = 0;
async function newAccount(price) {
  accounts += 1;
  const slug = `conta-${accounts}`;
  const row = await db.query(
    `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats, affiliate_enabled)
     values ($1, 'tiktok', 'Conta Teste', '@' || $1, 1000, $2, '{"likes": 10, "following": 0}', true) returning id`,
    [slug, price],
  );
  return row.rows[0].id;
}

async function placeOrder(coupon) {
  const accountId = await newAccount(50000);
  const [terms, privacy] = consent;
  return as(null, () =>
    db.query(
      `select public.place_order(p_account_id => $1, p_name => 'Cliente', p_email => null, p_whatsapp => '21977776666', p_document => $2,
         p_birth_date => null, p_instagram => null, p_city => null, p_state => null, p_payment_method => 'pix',
         p_terms_version => $3, p_terms_sha256 => $4, p_privacy_version => $5, p_privacy_sha256 => $6,
         p_source => 'instagram', p_referred_by => null, p_first_part_cents => null::integer, p_hold_minutes => 120,
         p_installments => null::integer, p_coupon_code => $7::text) as data`,
      [accountId, cpfFrom("111444777"), terms.version, terms.sha256, privacy.version, privacy.sha256, coupon],
    ),
  ).then((r) => r.rows[0].data);
}

async function placeCart(coupon) {
  const ids = [await newAccount(40000), await newAccount(30000)];
  const [terms, privacy] = consent;
  return as(null, () =>
    db.query(
      `select public.place_cart_order(p_account_ids => $1::uuid[], p_name => 'Cliente', p_whatsapp => '21977776666', p_document => $2,
         p_payment_method => 'pix', p_terms_version => $3, p_terms_sha256 => $4, p_privacy_version => $5, p_privacy_sha256 => $6,
         p_source => 'instagram', p_referred_by => null, p_first_part_cents => null::integer, p_installments => null::integer,
         p_coupon_code => $7::text) as data`,
      [ids, cpfFrom("111444777"), terms.version, terms.sha256, privacy.version, privacy.sha256, coupon],
    ),
  ).then((r) => r.rows[0].data);
}

async function setup() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com'), ('${PAMELA_USER}', 'pamela@exemplo.com'), ('${BRUNO_USER}', 'bruno@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into auth.sessions (id, user_id) values ('${ADMIN_SESSION}', '${ADMIN_ID}'), ('${PAMELA_SESSION}', '${PAMELA_USER}'), ('${BRUNO_SESSION}', '${BRUNO_USER}');
    insert into public.affiliates (id, user_id, code, name, email, whatsapp, document, status, terms_accepted_at, terms_sha256) values
      ('${PAMELA_ID}', '${PAMELA_USER}', 'pamelac6e', 'Pamela Costa', 'pamela@exemplo.com', '84991234567', '${cpfFrom("529982247")}', 'approved', now(), repeat('a', 64)),
      ('${BRUNO_ID}', '${BRUNO_USER}', 'bruno7c2', 'Bruno Lima', 'bruno@exemplo.com', '84991239999', '${cpfFrom("123456789")}', 'approved', now(), repeat('a', 64));
    update public.affiliate_program set enabled = true;
  `);
  const latest = async (slug) =>
    (await db.query(`select version, sha256 from public.legal_documents where slug = $1 order by published_at desc, version desc limit 1`, [slug])).rows[0];
  consent = [await latest("terms"), await latest("privacy")];
  const registered = await db.query(`select 1 from supabase_migrations.schema_migrations where version = '20270217120000'`);
  check(registered.rows.length === 1, "migration registrada em schema_migrations");
}

async function changeCode() {
  console.log("\ncódigo do link");
  check((await adminSetCode(PAMELA_ID, " Pamela ")).rows[0].code === "pamela", "o Jota troca pamelac6e por pamela (minúsculo, sem espaço)");
  check((await codeOf(PAMELA_ID)) === "pamela", "o código novo fica gravado");
  check((await track("pamelac6e"))?.click_id, "link antigo (pamelac6e) ainda conta clique");
  check((await track("PAMELA"))?.click_id, "link novo conta clique");
  check((await clicksOf(PAMELA_ID)) === 2, "os dois cliques são da Pamela");

  check((await errorOf(() => adminSetCode(BRUNO_ID, "pamela"))).includes("affiliate_code_taken"), "código atual de outro afiliado: recusado");
  check((await errorOf(() => adminSetCode(BRUNO_ID, "pamelac6e"))).includes("affiliate_code_taken"), "código antigo de outro afiliado: recusado");
  check((await errorOf(() => adminSetCode(BRUNO_ID, "ab"))).includes("invalid_affiliate_code"), "código curto: recusado");
  check((await errorOf(() => adminSetCode(BRUNO_ID, "bru-no"))).includes("invalid_affiliate_code"), "código com hífen: recusado");
  check(
    (await errorOf(() => db.query(`update public.affiliates set code = 'pamelac6e' where id = $1`, [BRUNO_ID]))).includes("affiliate_code_taken"),
    "gatilho barra código antigo de outro mesmo fora da função",
  );

  check((await errorOf(() => mySetCode(PAMELA_USER, "brunolima").then(() => adminSetCode(PAMELA_ID, "pamelac6e")))) === "", "voltar para um código antigo dele mesmo é permitido");
  check((await codeOf(PAMELA_ID)) === "pamelac6e", "voltou para pamelac6e");
  check((await track("pamela"))?.click_id && (await track("brunolima"))?.click_id, "os códigos intermediários seguem valendo");
  check((await errorOf(() => mySetCode(BRUNO_USER, "brunolima"))).includes("affiliate_code_taken"), "afiliado não pega código antigo de outro");

  check((await mySetCode(BRUNO_USER, "bruno")).rows[0].code === "bruno", "o afiliado troca o próprio código (1ª troca do dia)");
  await mySetCode(BRUNO_USER, "brunoo");
  await mySetCode(BRUNO_USER, "brunooo");
  check((await errorOf(() => mySetCode(BRUNO_USER, "brunoooo"))).includes("too_many_attempts"), "4ª troca no mesmo dia: limite");
  check((await codeOf(BRUNO_ID)) === "brunooo", "a troca recusada pelo limite não muda nada");

  check(
    (await errorOf(() => as(BRUNO_USER, () => db.query(`select public.admin_set_affiliate_code($1, 'qualquer')`, [PAMELA_ID])))).includes("forbidden"),
    "afiliado não troca o código de outro pela função do Jota",
  );
  check(
    (await errorOf(() => as(null, () => db.query(`select public.apply_affiliate_code($1, 'qualquer')`, [PAMELA_ID])))) !== "",
    "anon não chama a função interna",
  );
  const aliases = await as(BRUNO_USER, () => db.query(`select code from public.affiliate_code_aliases order by code`));
  check(aliases.rows.every((row) => row.code.startsWith("bruno")) && aliases.rows.length === 3, "o afiliado lê só os próprios códigos antigos");
  check((await errorOf(() => as(null, () => db.query(`select * from public.affiliate_code_aliases`)))) !== "", "anon não lê os códigos antigos");

  const fresh = await db.query(`select public.new_affiliate_code('Pamela') as code`);
  check(/^pamela[0-9a-f]{3}$/.test(fresh.rows[0].code), "código gerado no cadastro continua no formato antigo");
}

async function whatsappCode() {
  console.log("\nWhatsApp");
  const contact = await db.query(`insert into public.whatsapp_contacts (phone) values ('5521977776666') returning id`);
  const contactId = contact.rows[0].id;
  await db.query(
    `insert into public.whatsapp_chat (contact_id, direction, author, body, status) values ($1, 'in', 'customer', $2, 'received')`,
    [contactId, "Oi, meu código favorito é outro. Vim por indicação (código: brunoo)."],
  );
  const marked = await db.query(`select affiliate_id from public.whatsapp_contacts where id = $1`, [contactId]);
  check(marked.rows[0].affiliate_id === BRUNO_ID, "código antigo na conversa marca o afiliado, mesmo com outro \"código\" antes");
}

async function referralCoupon() {
  console.log("\ncupom de indicação");
  check(
    (await errorOf(() => db.query(`insert into public.coupons (code, kind, value, affiliate_id) values ('PAMELA', 'percent', 0, $1)`, [PAMELA_ID]))) === "",
    "cupom 0% de afiliado é aceito",
  );
  check(
    (await errorOf(() => db.query(`insert into public.coupons (code, kind, value) values ('LOJA0', 'percent', 0)`))).includes("coupons_value_check"),
    "cupom 0% sem afiliado é recusado",
  );
  check(
    (await errorOf(() => db.query(`insert into public.coupons (code, kind, value, affiliate_id) values ('PAMELAFIX', 'fixed', 0, $1)`, [PAMELA_ID]))) !== "",
    "valor fixo zero continua recusado",
  );

  const accountId = await newAccount(50000);
  const shown = await as(null, () => db.query(`select public.preview_coupon('pamela', $1) as data`, [accountId])).then((r) => r.rows[0].data);
  check(shown.discount_cents === 0 && shown.total_cents === 50000 && !shown.error, "prévia do checkout aceita o cupom 0% (sem desconto)");

  const order = await placeOrder("pamela");
  check(order.discount_cents === 0 && order.total_cents === 50000, "pedido com cupom 0%: total igual ao preço");
  await db.query(`update public.orders set status = 'paid' where code = $1`, [order.code]);
  const commission = await db.query(`select affiliate_id, via, status from public.affiliate_commissions where order_code = $1`, [order.code]);
  check(
    commission.rows[0]?.affiliate_id === PAMELA_ID && commission.rows[0]?.via === "coupon" && commission.rows[0]?.status === "pending",
    "pedido pago com cupom 0% gera comissão via cupom para a Pamela",
  );

  const cart = await placeCart("PAMELA");
  check(cart.discount_cents === 0, "carrinho com cupom 0% é registrado sem desconto");

  await db.query(`delete from public.affiliates where id = $1`, [PAMELA_ID]);
  const orphan = await db.query(`select active, affiliate_id from public.coupons where code = 'PAMELA'`);
  check(orphan.rows[0]?.active === false && orphan.rows[0]?.affiliate_id === null, "apagar o afiliado desativa o cupom 0% (fica guardado)");
}

async function selfMadeCoupon() {
  console.log("\ncupom criado pelo afiliado");
  const create = (code) => as(BRUNO_USER, () => db.query(`select * from public.create_my_affiliate_coupon($1)`, [code]));
  check((await errorOf(() => create("x"))).includes("invalid_coupon_code"), "código inválido: recusado");
  check((await errorOf(() => create("pamela"))).includes("coupon_code_taken"), "código de outro cupom: recusado");
  const created = await create(" bruno ");
  check(created.rows[0]?.code === "BRUNO" && created.rows[0]?.value === 0 && created.rows[0]?.kind === "percent", "o afiliado cria BRUNO sem desconto");
  const stored = await db.query(`select affiliate_id, created_by_affiliate from public.coupons where code = 'BRUNO'`);
  check(stored.rows[0]?.affiliate_id === BRUNO_ID && stored.rows[0]?.created_by_affiliate === true, "o cupom fica ligado a ele e marcado como criado por ele");
  const request = () => as(BRUNO_USER, () => db.query(`select * from public.my_affiliate_coupon_request()`)).then((r) => r.rows[0]);
  const mineNow = () => as(BRUNO_USER, () => db.query(`select * from public.my_affiliate_coupon()`)).then((r) => r.rows[0]);
  const review = (code, change) => as(ADMIN_ID, () => db.query(`update public.coupons set ${change} where code = $1 and affiliate_review = 'pending' returning id`, [code]));
  check((await request())?.review === "pending" && (await mineNow()) === undefined, "o cupom nasce em análise e ainda não vale no painel dele");
  const account = await newAccount(50000);
  const blocked = await as(null, () => db.query(`select public.preview_coupon('BRUNO', $1) as data`, [account])).then((r) => r.rows[0].data, (error) => ({ error: error.message }));
  check(String(blocked.error).includes("coupon_inactive"), "cliente não usa cupom em análise");
  check((await errorOf(() => create("BRUNO2"))).includes("coupon_pending"), "com cupom em análise, não pede outro");
  const self = await as(BRUNO_USER, () => db.query(`update public.coupons set active = true where code = 'BRUNO' returning id`)).then((r) => r.rows.length, () => 0);
  check(self === 0, "o afiliado não aprova o próprio cupom");
  await review("BRUNO", "affiliate_review = 'rejected'");
  check((await request())?.review === "rejected", "recusado: o painel dele mostra");
  await create("BRUNOLIMA");
  check((await request())?.code === "BRUNOLIMA", "depois da recusa ele pede outro nome");
  await review("BRUNOLIMA", "active = true");
  const approvedRow = await db.query(`select active, affiliate_review from public.coupons where code = 'BRUNOLIMA'`);
  check(approvedRow.rows[0].active && approvedRow.rows[0].affiliate_review === "approved" && (await request()) === undefined, "aprovado: passa a valer e sai da análise");
  const mine = { rows: [await mineNow()] };
  check(mine.rows[0]?.code === "BRUNOLIMA" && mine.rows[0]?.value === 0, "o painel dele lê o cupom 0%");
  const notice = await db.query(`select 1 from public.notifications where title = 'Cupom de afiliado para aprovar'`);
  check((await errorOf(() => create("BRUNO2"))).includes("coupon_exists"), "com cupom valendo, não cria outro");
  check(notice.rows.length === 2, "a loja recebe o aviso do cupom novo");
  check((await errorOf(() => as(null, () => db.query(`select * from public.create_my_affiliate_coupon('ANON')`)))) !== "", "anon não cria cupom");
}

async function permanentLink() {
  console.log("\nlink permanente");
  const clickId = (await track("brunooo")).click_id;
  await db.query(`update public.affiliate_clicks set created_at = now() - interval '2 years' where id = $1`, [clickId]);
  const attach = async () => {
    // O banco limita pedidos em aberto por CPF.
    await db.exec(`update public.orders set status = 'canceled' where status = 'awaiting_payment'`);
    const order = await placeOrder(null);
    return as(null, () => db.query(`select public.attach_affiliate_click($1, $2) as ok`, [order.code, clickId])).then((r) => r.rows[0].ok);
  };
  check((await attach()) === true, "clique de 2 anos atrás ainda liga o pedido ao afiliado");
  const setDays = (days) => as(ADMIN_ID, () => db.query(`update public.affiliate_program set link_days = $1 where id`, [days]));
  await setDays(30);
  check((await attach()) === false, "com prazo de 30 dias, o mesmo clique não conta");
  check((await errorOf(() => setDays(400))).includes("link_days"), "prazo de 400 dias: recusado");
  check((await errorOf(() => setDays(36500))) === "", "volta para permanente");
}

async function whatsappMessage() {
  console.log("\nmensagem do WhatsApp");
  const save = (message) => as(ADMIN_ID, () => db.query(`update public.affiliate_program set whatsapp_message = $1 where id`, [message]));
  check((await errorOf(() => save("Olá! Quero ver as contas."))).includes("whatsapp_message"), "mensagem sem {codigo}: recusada");
  check((await errorOf(() => save("Olá! Vim pelo {codigo}."))).includes("whatsapp_message"), "{codigo} sem a palavra código: recusado");
  check((await errorOf(() => save("Oi! Quero comprar uma conta. Código: {codigo}"))) === "", "mensagem com \"Código: {codigo}\": aceita");
  const read = await as(null, () => db.query(`select whatsapp_message from public.affiliate_program`));
  check(read.rows[0]?.whatsapp_message?.includes("{codigo}"), "anon lê a mensagem (página /indicacao)");
  check((await errorOf(() => save(null))) === "", "limpar volta para a mensagem padrão");
}

await setup();
await changeCode();
await whatsappCode();
await referralCoupon();
await selfMadeCoupon();
await permanentLink();
await whatsappMessage();
console.log(failures === 0 ? "\ntudo ok" : `\n${failures} falha(s)`);
process.exit(failures === 0 ? 0 : 1);
