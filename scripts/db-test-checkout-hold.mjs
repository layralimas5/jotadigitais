// Testa a pré-reserva do checkout (migration checkout_prehold) num Postgres em memória: guardar as contas ao entrar no
// checkout, outra pessoa bloqueada, a mesma pessoa finaliza, prazo vencido libera, um carrinho por pessoa, sem renovar,
// limites por rede e nada de leitura direta da tabela. Uso: npm run db:test:checkout-hold
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");
const ADMIN_ID = "00000000-0000-0000-0000-00000000a001";

/** Tokens anônimos de navegador (UUID v4), um por pessoa. */
const PEOPLE = {
  maria: "3f0c2a1e-8b4d-4c6e-9a7b-1d2e3f4a5b6c",
  joao: "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
  ana: "0b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
  bia: "5e6f7a8b-9c0d-4e1f-a2b3-c4d5e6f7a8b9",
  caio: "6f7a8b9c-0d1e-4f2a-b3c4-d5e6f7a8b9c0",
  davi: "7a8b9c0d-1e2f-4a3b-84d5-e6f7a8b9c0d1",
  eva: "8b9c0d1e-2f3a-4b4c-95e6-f7a8b9c0d1e2",
};
const HOME_IP = "198.51.100.10";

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

/** Roda como o papel indicado, com os cabeçalhos que o PostgREST repassaria (token da pessoa e IP da Cloudflare). */
async function as(role, { holder = null, ip = HOME_IP } = {}, fn) {
  const headers = {};
  if (holder) headers["x-checkout-holder"] = holder;
  if (ip) headers["cf-connecting-ip"] = ip;
  const claims = role === "authenticated" ? JSON.stringify({ sub: ADMIN_ID, aal: "aal1" }) : "";
  await db.exec("reset role;");
  await db.query(
    `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false), set_config('request.headers', $3, false)`,
    [role === "authenticated" ? ADMIN_ID : "", claims, JSON.stringify(headers)],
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
    return null;
  } catch (error) {
    return error;
  }
}

async function rejects(fn, pattern) {
  const error = await errorOf(fn);
  return error !== null && pattern.test(String(error.message));
}

const start = (holder, ids, ip) =>
  as("anon", { holder, ip }, () => db.query(`select public.start_checkout_hold($1::uuid[]) as data`, [ids])).then((r) => r.rows[0].data);
const release = (holder, ids, ip) => as("anon", { holder, ip }, () => db.query(`select public.release_checkout_hold($1::uuid[])`, [ids]));

/** Volta no tempo as pré-reservas da pessoa (os testes não esperam 5 minutos de verdade). */
const travel = (holder, minutes) =>
  db.query(
    `update public.checkout_holds
       set created_at = created_at - make_interval(mins => $2), expires_at = expires_at - make_interval(mins => $2)
     where holder_hash = encode(extensions.digest($1, 'sha256'), 'hex')`,
    [holder, minutes],
  );

const holdsOf = (holder) =>
  db
    .query(`select * from public.checkout_holds where holder_hash = encode(extensions.digest($1, 'sha256'), 'hex') order by created_at`, [holder])
    .then((r) => r.rows);

function cpfFrom(base) {
  const digits = base.split("").map(Number);
  for (const length of [9, 10]) {
    const total = digits.slice(0, length).reduce((sum, digit, index) => sum + digit * (length + 1 - index), 0);
    digits.push(total % 11 < 2 ? 0 : 11 - (total % 11));
  }
  return digits.join("");
}

let buyers = 0;
function nextBuyer() {
  buyers += 1;
  const n = String(buyers).padStart(2, "0");
  return { whatsapp: `849777700${n}`, document: cpfFrom(`7${n}${n}4455`.slice(0, 9)), ip: `10.9.0.${buyers}` };
}

let accounts = 0;
async function newAccount(slug) {
  accounts += 1;
  const row = await db.query(
    `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
     values ($1, 'tiktok', 'Conta Teste', '@' || $1, 1000, $2, '{"likes": 10, "following": 0}') returning id`,
    [slug, 30000 + accounts * 1000],
  );
  return row.rows[0].id;
}

/**
 * Checkout de uma conta pelos nomes, como o site faz pelo PostgREST (versão de 20 argumentos). Cada comprador vem de um IP
 * próprio, para o limite de pedidos abertos por IP do place_order não se misturar com o teste.
 */
function placeOrder(holder, accountId, ip) {
  const buyer = nextBuyer();
  const [terms, privacy] = consent;
  return as("anon", { holder, ip: ip ?? buyer.ip }, () =>
    db.query(
      `select public.place_order(p_account_id => $1, p_name => 'Cliente Teste', p_email => null, p_whatsapp => $2, p_document => $3,
         p_birth_date => null, p_instagram => null, p_city => null, p_state => null, p_payment_method => 'pix',
         p_terms_version => $4, p_terms_sha256 => $5, p_privacy_version => $6, p_privacy_sha256 => $7,
         p_source => 'instagram', p_referred_by => null, p_first_part_cents => null::integer, p_hold_minutes => 120,
         p_installments => null::integer, p_coupon_code => null::text) as data`,
      [accountId, buyer.whatsapp, buyer.document, terms.version, terms.sha256, privacy.version, privacy.sha256],
    ),
  ).then((r) => r.rows[0].data);
}

function placeCart(holder, accountIds, ip) {
  const buyer = nextBuyer();
  const [terms, privacy] = consent;
  return as("anon", { holder, ip: ip ?? buyer.ip }, () =>
    db.query(
      `select public.place_cart_order(p_account_ids => $1::uuid[], p_name => 'Cliente Carrinho', p_whatsapp => $2, p_document => $3,
         p_payment_method => 'pix', p_terms_version => $4, p_terms_sha256 => $5, p_privacy_version => $6, p_privacy_sha256 => $7,
         p_source => 'instagram', p_referred_by => null, p_first_part_cents => null::integer, p_installments => null::integer,
         p_coupon_code => null::text) as data`,
      [accountIds, buyer.whatsapp, buyer.document, terms.version, terms.sha256, privacy.version, privacy.sha256],
    ),
  ).then((r) => r.rows[0].data);
}

const secondsBetween = (later, earlier) => (new Date(later).getTime() - new Date(earlier).getTime()) / 1000;

async function setup() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com');`);
  const latest = async (slug) =>
    (await db.query(`select version, sha256 from public.legal_documents where slug = $1 order by published_at desc, version desc limit 1`, [slug])).rows[0];
  consent = [await latest("terms"), await latest("privacy")];
  console.log("migrations aplicadas");
}

async function holdAndFinalize() {
  console.log("\npré-reservar, bloquear e finalizar");
  const x = await newAccount("conta-x");
  check((await db.query(`select public.checkout_prehold_minutes() as m`)).rows[0].m === 5, "o prazo sai de checkout_prehold_minutes(): 5 minutos");

  const first = await start(PEOPLE.maria, [x]);
  const [row] = await holdsOf(PEOPLE.maria);
  check(first.status === "held" && first.seconds_left >= 299 && first.seconds_left <= 300, "Maria entra no checkout: a conta fica guardada por 5 minutos");
  check(row && Math.round(secondsBetween(row.expires_at, row.created_at)) === 300, "o banco grava o prazo de 5 minutos a partir de agora");

  const blocked = await start(PEOPLE.joao, [x]);
  check(
    blocked.status === "held_by_other" && blocked.accounts[0]?.handle === "@conta-x" && blocked.seconds_left > 0 && blocked.seconds_left <= 300,
    "João abre o checkout da mesma conta: alguém está finalizando, com o @ e quanto falta",
  );
  check((await holdsOf(PEOPLE.joao)).length === 0, "o aviso não cria pré-reserva para o João");

  const joaoOrder = await errorOf(() => placeOrder(PEOPLE.joao, x));
  const hint = joaoOrder?.hint ? JSON.parse(joaoOrder.hint) : null;
  check(
    /account_unavailable/.test(String(joaoOrder?.message)) && joaoOrder?.detail === "checkout_hold" && hint?.handle === "@conta-x" && hint.seconds_left > 0,
    "João tenta finalizar: account_unavailable com detail checkout_hold, o @ e os segundos no hint",
  );
  check(await rejects(() => placeOrder(null, x), /account_unavailable/), "site antigo (sem o cabeçalho) também não leva a conta guardada");

  const again = await start(PEOPLE.maria, [x]);
  check(again.status === "held" && new Date(again.expires_at).getTime() === new Date(first.expires_at).getTime(), "Maria recarrega: mesmo prazo, não renova");

  const order = await placeOrder(PEOPLE.maria, x);
  const reservedFor = secondsBetween(order.expires_at, new Date().toISOString());
  check(order.status === "awaiting_payment" && reservedFor > 590 && reservedFor <= 600, "Maria finaliza: a pré-reserva vira a reserva normal de 10 minutos");
  const account = (await db.query(`select status from public.accounts where id = $1`, [x])).rows[0];
  check(account.status === "reserved", "a conta fica reservada pelo pedido");
  check((await holdsOf(PEOPLE.maria)).every((hold) => hold.ordered_at !== null), "a pré-reserva fica marcada como pedido");
  check((await start(PEOPLE.joao, [x])).status === "unavailable", "depois do pedido, o João vê a conta indisponível");

  const free = await newAccount("conta-livre");
  check(Boolean((await placeOrder(null, free)).code), "conta sem pré-reserva segue o fluxo antigo, mesmo sem o cabeçalho");

  const next = await newAccount("conta-seguinte");
  check((await start(PEOPLE.maria, [next])).status === "held", "quem comprou pode pré-reservar outra conta na hora");
}

async function expiry() {
  console.log("\nprazo vencido e sem renovar");
  const y = await newAccount("conta-y");
  const z = await newAccount("conta-z");
  check((await start(PEOPLE.ana, [y])).status === "held", "Ana pré-reserva a conta");
  await travel(PEOPLE.ana, 6);
  const joao = await start(PEOPLE.joao, [y]);
  check(joao.status === "held", "passados os 5 minutos, a conta está livre para o João (só o horário, sem cron)");
  check((await start(PEOPLE.ana, [y])).status === "held_by_other", "Ana volta depois: a conta agora está com o João");
  check((await start(PEOPLE.ana, [z])).status === "expired", "Ana não ganha pré-reserva nova logo depois que a dela acabou");
  check((await holdsOf(PEOPLE.ana)).length === 1, "o expired não cria pré-reserva");
  await travel(PEOPLE.ana, 10);
  check((await start(PEOPLE.ana, [z])).status === "held", "10 minutos depois do fim, Ana pode pré-reservar de novo");

  const order = await placeOrder(PEOPLE.joao, y);
  check(order.status === "awaiting_payment", "João finaliza a conta que voltou");
}

async function oneCartAtATime() {
  console.log("\num carrinho por vez");
  const [p, q, r] = [await newAccount("conta-p"), await newAccount("conta-q"), await newAccount("conta-r")];
  const cart = await start(PEOPLE.bia, [p, q]);
  check(cart.status === "held", "Bia pré-reserva um carrinho com duas contas");
  check((await start(PEOPLE.bia, [q, p])).status === "held", "a ordem das contas não importa: é o mesmo carrinho");

  const second = await start(PEOPLE.bia, [r]);
  check(
    second.status === "busy" && second.accounts.map((item) => item.handle).join(",") === "@conta-p,@conta-q",
    "segundo carrinho da mesma pessoa é recusado, dizendo qual está guardado",
  );
  check((await start(PEOPLE.caio, [r])).status === "held", "a conta do segundo carrinho segue livre para os outros");
  await release(PEOPLE.caio, [r]);

  await release(PEOPLE.bia, [p, q]);
  check((await start(PEOPLE.caio, [p])).status === "held", "liberar solta as contas na hora");
  await release(PEOPLE.caio, [p]);

  const switched = await start(PEOPLE.bia, [r]);
  check(
    switched.status === "held" && new Date(switched.expires_at).getTime() === new Date(cart.expires_at).getTime(),
    "trocar de carrinho dentro dos 5 minutos não renova o prazo",
  );
  await release(PEOPLE.bia, [p, q]);
  check((await start(PEOPLE.caio, [r])).status === "held_by_other", "a aba antiga, ao sair, não solta o carrinho novo");

  await release(PEOPLE.bia, [r]);
  const back = await start(PEOPLE.bia, [r]);
  check(back.status === "held" && new Date(back.expires_at).getTime() === new Date(cart.expires_at).getTime(), "sair e voltar também não renova");
}

async function cartCheckout() {
  console.log("\ncarrinho");
  const [s, t, u] = [await newAccount("conta-s"), await newAccount("conta-t"), await newAccount("conta-u")];
  check((await start(PEOPLE.davi, [s, t])).status === "held", "Davi pré-reserva o carrinho");
  const eva = await start(PEOPLE.eva, [t, u]);
  check(
    eva.status === "held_by_other" && eva.accounts.length === 1 && eva.accounts[0].handle === "@conta-t",
    "Eva tenta um carrinho com uma conta em comum: o aviso aponta só a conta guardada",
  );
  check(await rejects(() => placeCart(PEOPLE.eva, [t, u]), /account_unavailable/), "Eva não finaliza o carrinho com a conta guardada");
  check((await db.query(`select count(*)::int as n from public.orders where account_id = $1`, [u])).rows[0].n === 0, "nada do carrinho da Eva fica reservado");

  const order = await placeCart(PEOPLE.davi, [s, t]);
  const items = (await db.query(`select status, expires_at from public.orders where cart_code = $1`, [order.code])).rows;
  check(items.length === 2 && items.every((item) => item.status === "awaiting_payment"), "Davi finaliza o carrinho inteiro com a pré-reserva dele");
  check((await holdsOf(PEOPLE.davi)).every((hold) => hold.ordered_at !== null), "a pré-reserva do carrinho vira pedido");
}

async function limits() {
  console.log("\nlimites contra abuso");
  const shared = "203.0.113.50";
  const tokens = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"];
  const four = [await newAccount("rede-1"), await newAccount("rede-2"), await newAccount("rede-3"), await newAccount("rede-4")];
  const [extra, sixth] = [await newAccount("rede-5"), await newAccount("rede-6")];
  check((await start(tokens[0], four, shared)).status === "held", "uma rede pré-reserva até 5 contas (carrinho de 4)");
  check((await start(tokens[1], [extra], shared)).status === "held", "outra pessoa na mesma rede completa as 5");
  check((await start(tokens[2], [sixth], shared)).status === "limited", "a sexta conta da mesma rede segue sem pré-reserva (limited)");
  check(Boolean((await placeOrder(tokens[2], sixth, shared)).code), "com limited, a pessoa ainda compra normalmente");
  const seventh = await newAccount("rede-7");
  await release(tokens[1], [extra], shared);
  check((await start(tokens[1], [extra, seventh], shared)).status === "limited", "sair e voltar com um carrinho maior não fura o limite da rede");
  check((await start(tokens[1], [extra], shared)).status === "held", "voltando com o mesmo carrinho, cabe de novo nas 5");

  const v6a = "44444444-4444-4444-8444-444444444444";
  const v6b = "55555555-5555-4555-8555-555555555555";
  const ipv6 = [await newAccount("v6-1"), await newAccount("v6-2"), await newAccount("v6-3"), await newAccount("v6-4"), await newAccount("v6-5")];
  const v6more = await newAccount("v6-6");
  check((await start(v6a, ipv6, "2001:db8:1:2::1")).status === "held", "IPv6: um carrinho de 5 contas");
  check((await start(v6b, [v6more], "2001:db8:1:2:ffff::9")).status === "limited", "trocar de endereço dentro do mesmo /64 não fura o limite");
  const network = (await db.query(`select public.rate_limit_network('::ffff:198.51.100.7') as a, public.rate_limit_network('não é ip') as b`)).rows[0];
  check(network.a === "198.51.100.7" && network.b === "não é ip", "IPv4 dentro de IPv6 conta como o IPv4; texto estranho não quebra");

  const burst = "192.0.2.77";
  const target = await newAccount("rajada");
  let allowed = 0;
  for (let attempt = 0; attempt < 31; attempt += 1) {
    const token = `9${String(attempt).padStart(7, "0")}-0000-4000-8000-000000000000`;
    const result = await start(token, [target], burst);
    if (result.status === "held") {
      allowed += 1;
      await release(token, [target], burst);
    }
  }
  check(allowed === 30, "30 pré-reservas novas por hora por rede; a 31ª segue sem pré-reserva");
  const alert = await db.query(`select count(*)::int as n from public.notifications where kind = 'security' and body like '%pré-reserva do checkout%'`);
  check(alert.rows[0].n === 1, "estourar o limite avisa o Jota no sininho, uma vez");
}

async function inputChecks() {
  console.log("\nentrada");
  const k = await newAccount("conta-k");
  check(await rejects(() => start(null, [k]), /invalid_holder/), "sem o cabeçalho do token: invalid_holder");
  check(await rejects(() => start("nao-e-um-token", [k]), /invalid_holder/), "token fora do formato: invalid_holder");
  check(await rejects(() => start("3F0C2A1E-8B4D-4C6E-9A7B-1D2E3F4A5B6C", [k]), /invalid_holder/), "token só aceita o formato do navegador (minúsculas, v4)");
  check(await rejects(() => release(null, [k]), /invalid_holder/), "liberar sem token: invalid_holder");
  check(await rejects(() => start(PEOPLE.caio, []), /invalid_cart/), "lista vazia: invalid_cart");
  check(await rejects(() => start(PEOPLE.caio, [k, k]), /invalid_cart/), "conta repetida: invalid_cart");
  const eleven = Array.from({ length: 11 }, (_, index) => `00000000-0000-4000-8000-0000000000${String(index).padStart(2, "0")}`);
  check(await rejects(() => start(PEOPLE.caio, eleven), /invalid_cart/), "mais contas que o carrinho aceita: invalid_cart");
  check(await rejects(() => start(PEOPLE.caio, ["00000000-0000-4000-8000-000000000099"]), /account_not_found/), "conta que não existe: account_not_found");
}

async function accessChecks() {
  console.log("\nacesso");
  for (const role of ["anon", "authenticated"]) {
    check(await rejects(() => as(role, {}, () => db.query(`select * from public.checkout_holds`)), /permission denied/), `${role} não lê a tabela`);
    check(
      await rejects(
        () => as(role, {}, () => db.query(`insert into public.checkout_holds (holder_hash, account_ids, expires_at) values (repeat('a', 64), '{}', now() + interval '1 hour')`)),
        /permission denied/,
      ),
      `${role} não grava direto na tabela`,
    );
    check(await rejects(() => as(role, {}, () => db.query(`delete from public.checkout_holds`)), /permission denied/), `${role} não apaga direto da tabela`);
  }
  const rls = await db.query(`select relrowsecurity from pg_class where oid = 'public.checkout_holds'::regclass`);
  check(rls.rows[0].relrowsecurity === true, "RLS ligada na tabela");
  for (const fn of [
    "public.claim_checkout_hold('00000000-0000-4000-8000-000000000001')",
    "public.request_checkout_holder()",
    "public.checkout_prehold_minutes()",
    "public.checkout_hold_ids('{}')",
  ]) {
    check(await rejects(() => as("anon", {}, () => db.query(`select ${fn}`)), /permission denied/), `visitante não chama ${fn.split("(")[0]}`);
  }

  const body = (await db.query(`select pg_get_functiondef('public.create_order(uuid,text,text,text,text,date,text,text,text,public.payment_method,integer,text)'::regprocedure) as def`)).rows[0].def;
  const claim = body.indexOf("perform public.claim_checkout_hold(acc.id);");
  check(
    claim > body.indexOf("raise exception 'account_unavailable'") && claim < body.indexOf("update public.orders set status = 'canceled'"),
    "create_order confere a pré-reserva depois de travar a conta e antes de criar o pedido",
  );
  check(body.split("claim_checkout_hold").length === 2, "a conferência entra uma vez só");
  const acl = (await db.query(`select proacl::text as acl from pg_proc where oid = 'public.create_order(uuid,text,text,text,text,date,text,text,text,public.payment_method,integer,text)'::regprocedure`)).rows[0].acl;
  check(!/anon|authenticated/.test(acl ?? ""), "create_order continua fechado para o visitante");
}

async function main() {
  await setup();
  await holdAndFinalize();
  await expiry();
  await oneCartAtATime();
  await cartCheckout();
  await limits();
  await inputChecks();
  await accessChecks();

  if (failures > 0) {
    console.error(`\n${failures} checagem(ns) falharam.`);
    process.exit(1);
  }
  console.log("\ntudo certo.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
