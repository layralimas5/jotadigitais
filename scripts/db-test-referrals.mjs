// Testa as indicações para conferir (migration referral_affiliate_matches) num Postgres em memória: quais vendas
// entram na lista, quem lista, descarta e aprova, e a aprovação em lote. Uso: npm run db:test:referrals
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");

const ADMIN_ID = "00000000-0000-0000-0000-00000000a001";
const ADMIN_SESSION = "00000000-0000-0000-0000-0000000005a1";
/** Ajudante só com a permissão Pedidos: não mexe em afiliados. */
const HELPER_ID = "00000000-0000-0000-0000-00000000c003";
const HELPER_SESSION = "00000000-0000-0000-0000-0000000005c3";
const AFFILIATE_USER_ID = "00000000-0000-0000-0000-00000000d004";
const AFFILIATE_ID = "00000000-0000-0000-0000-0000000000f1";

const SESSION_OF = { [ADMIN_ID]: ADMIN_SESSION, [HELPER_ID]: HELPER_SESSION };

const db = new PGlite({ extensions: { pgcrypto } });
let failures = 0;

function check(condition, message) {
  if (condition) console.log(`  ok  ${message}`);
  else {
    failures += 1;
    console.error(`  FALHOU  ${message}`);
  }
}

async function as(userId, fn) {
  const claims = userId ? JSON.stringify({ sub: userId, aal: "aal1", session_id: SESSION_OF[userId] }) : "";
  await db.exec("reset role;");
  await db.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [userId ?? "", claims]);
  await db.exec(userId ? "set role authenticated;" : "set role anon;");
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

const candidates = async () => (await as(ADMIN_ID, () => db.query(`select * from public.referral_match_candidates()`))).rows;
const approve = async (userId, codes) =>
  (await as(userId, () => db.query(`select public.assign_orders_affiliate($1, $2) as result`, [codes, AFFILIATE_ID]))).rows[0].result;

async function main() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com'), ('${HELPER_ID}', 'ajudante@exemplo.com'), ('${AFFILIATE_USER_ID}', 'thais@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into public.admin_users (user_id, name, role, permissions) values ('${HELPER_ID}', 'Ajudante', 'helper', '{orders}');
    insert into auth.sessions (id, user_id) values ('${ADMIN_SESSION}', '${ADMIN_ID}'), ('${HELPER_SESSION}', '${HELPER_ID}');
    update public.affiliate_program set enabled = true, commission_kind = 'percent', commission_value = 10;
    insert into public.affiliates (id, user_id, code, name, email, status, terms_accepted_at, terms_sha256)
      values ('${AFFILIATE_ID}', '${AFFILIATE_USER_ID}', 'thaise5c', 'Thais Favero', 'thais@exemplo.com', 'approved', now(), repeat('a', 64));
    insert into public.orders (code, cart_code, account_handle, account_name, account_platform, customer_name, customer_email, payment_method, total_cents, status, expires_at, customer_referred_by)
    values
      ('JD-REF001', null, '@um', 'Um', 'tiktok', 'Cliente Um', 'um@exemplo.com', 'pix', 10000, 'paid', now(), 'Thaís'),
      ('JD-REF002', null, '@dois', 'Dois', 'tiktok', 'Cliente Dois', 'dois@exemplo.com', 'pix', 20000, 'delivered', now(), '@thaisfavero'),
      ('JD-REF003', null, '@tres', 'Tres', 'tiktok', 'Cliente Tres', 'tres@exemplo.com', 'pix', 30000, 'paid', now(), '   '),
      ('JD-REF004', null, '@quatro', 'Quatro', 'tiktok', 'Cliente Quatro', 'quatro@exemplo.com', 'pix', 30000, 'awaiting_payment', now() + interval '1 hour', 'Thais'),
      ('JD-CART01', 'JD-CART01', '@cinco', 'Cinco', 'tiktok', 'Cliente Carrinho', 'cinco@exemplo.com', 'pix', 10000, 'paid', now(), 'Thais Favero'),
      ('JD-CART02', 'JD-CART01', '@seis', 'Seis', 'tiktok', 'Cliente Carrinho', 'cinco@exemplo.com', 'pix', 15000, 'paid', now(), 'Thais Favero'),
      ('JD-REF005', null, '@sete', 'Sete', 'tiktok', 'Cliente Cinco', 'sete@exemplo.com', 'pix', 30000, 'canceled', now(), 'Thais'),
      ('JD-REF006', null, '@oito', 'Oito', 'tiktok', 'Cliente Seis', 'oito@exemplo.com', 'pix', 30000, 'paid', now(), 'Thais');
    update public.orders set refunded_at = now() where code = 'JD-REF006';
  `);
  console.log("migrations aplicadas\n\nindicações para conferir");

  const listed = await candidates();
  check(
    JSON.stringify(listed.map((row) => row.code).sort()) === JSON.stringify(["JD-CART01", "JD-CART02", "JD-REF001", "JD-REF002"]),
    "lista pagas e entregues com quem indicou; fora: texto vazio, em aberto, cancelada e reembolsada",
  );
  check(listed.find((row) => row.code === "JD-CART02")?.cart_code === "JD-CART01", "pedido de carrinho vem com o código do principal");
  check(await rejects(() => as(HELPER_ID, () => db.query(`select * from public.referral_match_candidates()`)), /forbidden/), "ajudante sem Parceiros não lista");
  check(await rejects(() => as(null, () => db.query(`select * from public.referral_match_candidates()`)), /permission denied/), "visitante não lista");

  check(await rejects(() => as(HELPER_ID, () => db.query(`select public.dismiss_referral_match('JD-REF001')`)), /forbidden/), "ajudante não descarta");
  check(await rejects(() => as(null, () => db.query(`select public.dismiss_referral_match('JD-REF001')`)), /permission denied/), "visitante não descarta");
  await as(ADMIN_ID, () => db.query(`select public.dismiss_referral_match('JD-REF001')`));
  check(!(await candidates()).some((row) => row.code === "JD-REF001"), "\"não é dela\" tira a venda da lista");
  check(
    await rejects(() => as(ADMIN_ID, () => db.query(`select public.dismiss_referral_match('JD-ZZZZZZ')`)), /order_not_found/),
    "descartar pedido que não existe avisa",
  );

  check(await rejects(() => approve(HELPER_ID, ["JD-REF002"]), /forbidden/), "ajudante não aprova");
  check(await rejects(() => approve(null, ["JD-REF002"]), /permission denied/), "visitante não aprova");
  check(await rejects(() => approve(ADMIN_ID, []), /invalid/), "aprovar lista vazia é recusado");

  const result = await approve(ADMIN_ID, ["JD-REF002", "JD-CART02", "JD-CART01", "JD-ZZZZZZ"]);
  check(result.created === 3 && result.skipped === 1, "aprova a venda e o carrinho (uma vez só, 2 comissões); código desconhecido é pulado");
  const commissions = (await db.query(`select order_code, via, amount_cents, release_at from public.affiliate_commissions order by order_code`)).rows;
  check(commissions.length === 3 && commissions.every((row) => row.via === "manual"), "comissões nascem como indicação (manual)");
  check(commissions.find((row) => row.order_code === "JD-REF002")?.amount_cents === 2000, "comissão segue a regra do programa (10%)");
  check(commissions.find((row) => row.order_code === "JD-REF002")?.release_at !== null, "venda entregue já sai com a data de liberação");
  check((await candidates()).length === 0, "vendas aprovadas saem da lista");

  const again = await approve(ADMIN_ID, ["JD-REF002"]);
  check(again.created === 0 && again.skipped === 1, "aprovar de novo a mesma venda é pulado sem derrubar o lote");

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
