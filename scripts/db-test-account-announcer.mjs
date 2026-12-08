// Testa "quem anunciou a conta" e a trava do ajudante (migration account_announcer_lock) num Postgres em memória.
// Uso: npm run db:test:account-announcer
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");

const ADMIN_ID = "00000000-0000-0000-0000-00000000a001";
const ADMIN_SESSION = "00000000-0000-0000-0000-0000000005a1";
const HELPER_ID = "00000000-0000-0000-0000-00000000c003";
const HELPER_SESSION = "00000000-0000-0000-0000-0000000005c3";
const OTHER_ID = "00000000-0000-0000-0000-00000000c004";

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

/** Devolve a mensagem do erro, ou nulo quando o comando passa. */
async function errorOf(userId, sql, params = []) {
  try {
    await as(userId, () => db.query(sql, params));
    return null;
  } catch (error) {
    return String(error.message);
  }
}

const insertAccount = (userId, slug, extra = "") =>
  as(userId, () =>
    db.query(
      `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats${extra ? ", created_by, created_by_name" : ""})
       values ($1, 'tiktok', 'Conta Teste', '@teste', 1200, 50000, '{"likes": 10, "following": 0}'${extra})
       returning id, created_by, created_by_name`,
      [slug],
    ),
  );

async function main() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com'), ('${HELPER_ID}', 'ajudante@exemplo.com'), ('${OTHER_ID}', 'outro@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into public.admin_users (user_id, name, role, permissions) values ('${HELPER_ID}', 'Maria Ajudante', 'helper', '{accounts}');
    insert into auth.sessions (id, user_id) values ('${ADMIN_SESSION}', '${ADMIN_ID}'), ('${HELPER_SESSION}', '${HELPER_ID}');
  `);
  console.log("migrations aplicadas\n\nquem anunciou a conta");

  const [byHelper] = (await insertAccount(HELPER_ID, "conta-da-ajudante")).rows;
  check(byHelper.created_by === HELPER_ID && byHelper.created_by_name === "Maria Ajudante", "conta nova guarda o ajudante que anunciou, com o nome");

  const [byAdmin] = (await insertAccount(ADMIN_ID, "conta-do-admin")).rows;
  check(byAdmin.created_by === ADMIN_ID && byAdmin.created_by_name === "jota", "sem nome cadastrado, usa o começo do e-mail");

  const [forged] = (await insertAccount(HELPER_ID, "conta-forjada", `, '${OTHER_ID}', 'Outra Pessoa'`)).rows;
  check(forged.created_by === HELPER_ID && forged.created_by_name === "Maria Ajudante", "o painel não escolhe o autor: o banco grava quem está logado");

  const anonRead = await errorOf(null, `select created_by_name from public.accounts limit 1`);
  check(anonRead !== null, "visitante não lê quem anunciou");

  console.log("\ntrava do ajudante");
  const edit = await errorOf(HELPER_ID, `update public.accounts set price_cents = 10000 where id = $1`, [byHelper.id]);
  check(edit?.includes("só o admin pode editar"), "ajudante não muda o preço da conta que ele mesmo anunciou");

  const editOther = await errorOf(HELPER_ID, `update public.accounts set display_name = 'Outro nome' where id = $1`, [byAdmin.id]);
  check(editOther?.includes("só o admin pode editar"), "ajudante não edita conta anunciada por outra pessoa");

  const sold = await errorOf(HELPER_ID, `update public.accounts set status = 'sold' where id = $1`, [byHelper.id]);
  check(sold === null, "ajudante ainda troca o status (vendida)");

  const sameRow = await errorOf(HELPER_ID, `update public.accounts set price_cents = price_cents, status = 'available' where id = $1`, [byHelper.id]);
  check(sameRow === null, "salvar a conta inteira mudando só o status passa");

  const remove = await errorOf(HELPER_ID, `delete from public.accounts where id = $1`, [byHelper.id]);
  check(remove?.includes("só o admin pode apagar"), "ajudante não apaga conta anunciada");

  const adminEdit = await errorOf(ADMIN_ID, `update public.accounts set price_cents = 42000, created_by_name = 'Trocado' where id = $1`, [byHelper.id]);
  const { rows: afterAdmin } = await db.query(`select price_cents, created_by_name from public.accounts where id = $1`, [byHelper.id]);
  check(adminEdit === null && afterAdmin[0].price_cents === 42000, "admin edita a conta do ajudante");
  check(afterAdmin[0].created_by_name === "Maria Ajudante", "o autor não muda depois do cadastro, nem pelo admin");

  const adminDelete = await errorOf(ADMIN_ID, `delete from public.accounts where id = $1`, [forged.id]);
  check(adminDelete === null, "admin apaga");

  await db.exec(`delete from auth.users where id = '${HELPER_ID}'`);
  const { rows: afterRemoval } = await db.query(`select created_by, created_by_name from public.accounts where id = $1`, [byHelper.id]);
  check(afterRemoval[0].created_by === null && afterRemoval[0].created_by_name === "Maria Ajudante", "usuário removido: o nome de quem anunciou continua na conta");

  console.log(failures === 0 ? "\ntudo certo" : `\n${failures} falha(s)`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
