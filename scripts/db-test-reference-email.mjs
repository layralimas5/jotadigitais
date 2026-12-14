// Testa o e-mail de conferência da ficha da conta (migration account_reference_email) num Postgres em memória.
// Uso: npm run db:test:reference-email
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

const EMAIL = "conta.vinculada@gmail.com";
const READ = `select l.username, l.profile_password_plain as password, l.profile_backup_codes_plain as codes, l.profile_reference_email_plain as reference
  from public.account_profile_logins l where account_id = $1`;
const readAs = async (userId, accountId) => (await as(userId, () => db.query(READ, [accountId]))).rows[0];
const saveAs = (userId, accountId, value) =>
  errorOf(userId, `update public.account_profile_logins set reference_email = $2 where account_id = $1`, [accountId, value]);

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
  const account = await insertAccount(ADMIN_ID, "conta-conferencia");

  console.log("migrations aplicadas\n\ne-mail de conferência");
  await as(ADMIN_ID, () =>
    db.query(`insert into public.account_profile_logins (account_id, username, password, backup_codes, reference_email) values ($1, 'perfil', 'Senha1', '1111 2222', $2)`, [
      account,
      "  Conta.Vinculada@Gmail.com ",
    ]),
  );
  const { rows: raw } = await db.query(`select reference_email, reference_email_encrypted from public.account_profile_logins where account_id = $1`, [account]);
  check(raw[0].reference_email === null && raw[0].reference_email_encrypted !== null, "no banco só fica a versão cifrada");
  check((await readAs(ADMIN_ID, account)).reference === EMAIL, "admin lê o e-mail, sem espaços e em minúsculas");

  await as(ADMIN_ID, () => db.query(`update public.account_profile_logins set password = 'Senha2', backup_codes = null where account_id = $1`, [account]));
  const afterPassword = await readAs(ADMIN_ID, account);
  check(afterPassword.password === "Senha2" && afterPassword.reference === EMAIL, "trocar a senha e os códigos não apaga o e-mail");
  check((await saveAs(ADMIN_ID, account, "")) === null && (await readAs(ADMIN_ID, account)).reference === null, "texto vazio apaga o e-mail");
  const cleared = await readAs(ADMIN_ID, account);
  check(cleared.password === "Senha2" && cleared.username === "perfil", "apagar o e-mail não mexe no login do perfil");
  check((await saveAs(ADMIN_ID, account, "sem-arroba")) !== null, "e-mail inválido é recusado");
  check((await saveAs(ADMIN_ID, account, `${"a".repeat(250)}@x.com`)) !== null, "e-mail longo demais é recusado");
  check((await saveAs(ADMIN_ID, account, EMAIL)) === null, "admin salva o e-mail");

  console.log("\nquem vê");
  check((await readAs(HELPER_ID, account)) === undefined, "ajudante sem E-mails não lê");
  check((await saveAs(HELPER_ID, account, "outro@gmail.com")) === null && (await readAs(ADMIN_ID, account)).reference === EMAIL, "ajudante sem E-mails não troca");
  await db.query(`update public.admin_users set permissions = '{accounts,emails}' where user_id = $1`, [HELPER_ID]);
  check((await readAs(HELPER_ID, account))?.reference === EMAIL, "ajudante com E-mails lê");
  const dev = await readAs(DEV_ID, account);
  check(dev !== undefined && dev.reference === null, "desenvolvedora vê a ficha mas o e-mail volta nulo");
  check((await errorOf(null, READ, [account])) !== null, "visitante não lê");
  check(
    (await errorOf(null, `select public.profile_reference_email_plain(l) from public.account_profile_logins l`)) !== null,
    "visitante não chama a leitura do e-mail",
  );
  const accountColumns = (await db.query(`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'accounts'`)).rows;
  check(!accountColumns.some((row) => row.column_name.includes("reference")), "nada novo na tabela pública de contas");

  console.log("\nentrega automática");
  await db.query(
    `insert into public.orders (code, account_id, account_handle, account_name, account_platform, customer_name, customer_email, customer_whatsapp, payment_method, total_cents, status, expires_at)
     values ('JD-REF001', $1, '@teste', 'Conta Teste', 'tiktok', 'Bruna', 'bruna@exemplo.com', '11987654321', 'pix', 50000, 'awaiting_payment', now() + interval '1 hour')`,
    [account],
  );
  await db.query(`update public.orders set status = 'paid' where code = 'JD-REF001'`);
  await db.query(`grant usage on schema public to service_role`);
  const orderId = (await db.query(`select id from public.orders where code = 'JD-REF001'`)).rows[0].id;
  await db.exec("set role service_role;");
  const items = await db.query(`select * from public.whatsapp_delivery_items($1)`, [orderId]).finally(() => db.exec("reset role;"));
  check(items.rows.length === 1 && items.rows[0].reference_email === EMAIL && items.rows[0].profile_password === "Senha2", "função da entrega devolve o e-mail aberto");
  check((await errorOf(ADMIN_ID, `select * from public.whatsapp_delivery_items($1)`, [orderId])) !== null, "ninguém do painel chama a função da entrega");

  console.log("\naviso editável");
  check(
    (await errorOf(ADMIN_ID, `insert into public.message_templates (key, body) values ('reference_email_line', 'Só conferência: {email_conferencia}')`)) === null,
    "admin salva o aviso",
  );
  check((await errorOf(ADMIN_ID, `insert into public.message_templates (key, body) values ('chave_inventada', 'x')`)) !== null, "chave desconhecida continua recusada");

  console.log(failures === 0 ? "\ntudo certo" : `\n${failures} falha(s)`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
