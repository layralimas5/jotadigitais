// Testa os códigos reserva do Instagram (migration profile_backup_codes) num Postgres em memória.
// Uso: npm run db:test:backup-codes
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
const DEV_ID = "00000000-0000-0000-0000-00000000c004";
const DEV_SESSION = "00000000-0000-0000-0000-0000000005c4";

const SESSION_OF = { [ADMIN_ID]: ADMIN_SESSION, [HELPER_ID]: HELPER_SESSION, [DEV_ID]: DEV_SESSION };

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

const insertAccount = async (userId, slug) => {
  const { rows } = await as(userId, () =>
    db.query(
      `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats)
       values ($1, 'tiktok', 'Conta Teste', '@teste', 1200, 50000, '{"likes": 10, "following": 0}') returning id`,
      [slug],
    ),
  );
  return rows[0].id;
};

const CODES = "1234 5678\n8765 4321";
const READ = `select l.username, l.profile_password_plain as password, l.profile_backup_codes_plain as codes from public.account_profile_logins l where account_id = $1`;
const readAs = async (userId, accountId) => (await as(userId, () => db.query(READ, [accountId]))).rows[0];

async function main() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com'), ('${HELPER_ID}', 'ajudante@exemplo.com'), ('${DEV_ID}', 'dev@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into public.admin_users (user_id, role) values ('${DEV_ID}', 'developer');
    insert into public.admin_users (user_id, name, role, permissions) values ('${HELPER_ID}', 'Maria Ajudante', 'helper', '{accounts}');
    insert into auth.sessions (id, user_id) values ('${ADMIN_SESSION}', '${ADMIN_ID}'), ('${HELPER_SESSION}', '${HELPER_ID}'), ('${DEV_SESSION}', '${DEV_ID}');
  `);
  const account = await insertAccount(ADMIN_ID, "conta-instagram");

  console.log("migrations aplicadas\n\ncódigos reserva");
  await as(ADMIN_ID, () => db.query(`insert into public.account_profile_logins (account_id, username, password, backup_codes) values ($1, 'perfil', 'Senha1', $2)`, [account, CODES]));
  const { rows: raw } = await db.query(`select backup_codes, backup_codes_encrypted from public.account_profile_logins where account_id = $1`, [account]);
  check(raw[0].backup_codes === null && raw[0].backup_codes_encrypted !== null, "no banco só fica a versão cifrada");
  check((await readAs(ADMIN_ID, account)).codes === CODES, "admin lê os códigos");

  await as(ADMIN_ID, () => db.query(`update public.account_profile_logins set password = 'Senha2' where account_id = $1`, [account]));
  const afterPassword = await readAs(ADMIN_ID, account);
  check(afterPassword.password === "Senha2" && afterPassword.codes === CODES, "trocar só a senha não apaga os códigos");
  await as(ADMIN_ID, () => db.query(`update public.account_profile_logins set backup_codes = null where account_id = $1`, [account]));
  const cleared = await readAs(ADMIN_ID, account);
  check(cleared.codes === null && cleared.password === "Senha2", "apagar os códigos não mexe na senha");
  await as(ADMIN_ID, () => db.query(`update public.account_profile_logins set backup_codes = $2 where account_id = $1`, [account, CODES]));

  console.log("\nquem vê");
  check((await readAs(HELPER_ID, account)) === undefined, "ajudante sem E-mails não lê");
  await db.query(`update public.admin_users set permissions = '{accounts,emails}' where user_id = $1`, [HELPER_ID]);
  check((await readAs(HELPER_ID, account))?.codes === CODES, "ajudante com E-mails lê");
  check(!(await readAs(DEV_ID, account))?.codes, "desenvolvedora não lê");
  check((await errorOf(null, READ, [account])) !== null, "visitante não lê");

  console.log("\nexplicação editável");
  check((await errorOf(ADMIN_ID, `insert into public.message_templates (key, body) values ('backup_codes_line', 'Texto {codigos_reserva}')`)) === null, "admin salva a explicação");

  console.log(failures === 0 ? "\ntudo certo" : `\n${failures} falha(s)`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
