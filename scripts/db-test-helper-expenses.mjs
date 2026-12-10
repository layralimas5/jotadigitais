// Testa o gasto da conta lançado pelo ajudante (migration helper_account_expenses) num Postgres em memória.
// Uso: npm run db:test:helper-expenses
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
const ORDERS_ID = "00000000-0000-0000-0000-00000000c004";
const ORDERS_SESSION = "00000000-0000-0000-0000-0000000005c4";

const SESSION_OF = { [ADMIN_ID]: ADMIN_SESSION, [HELPER_ID]: HELPER_SESSION, [ORDERS_ID]: ORDERS_SESSION };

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

const INSERT_EXPENSE = `insert into public.expenses (description, category, amount_cents, account_id)
  values ('Gasto da conta @teste', $1, 5000, $2) returning id, created_by`;

const countAs = async (userId, table) => (await as(userId, () => db.query(`select count(*)::int as total from public.${table}`))).rows[0].total;

async function main() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com'), ('${HELPER_ID}', 'ajudante@exemplo.com'), ('${ORDERS_ID}', 'pedidos@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into public.admin_users (user_id, name, role, permissions) values
      ('${HELPER_ID}', 'Maria Ajudante', 'helper', '{accounts}'), ('${ORDERS_ID}', 'Ana Pedidos', 'helper', '{orders}');
    insert into auth.sessions (id, user_id) values ('${ADMIN_SESSION}', '${ADMIN_ID}'), ('${HELPER_SESSION}', '${HELPER_ID}'), ('${ORDERS_SESSION}', '${ORDERS_ID}');
  `);
  const helperAccount = await insertAccount(HELPER_ID, "conta-da-ajudante");
  const adminAccount = await insertAccount(ADMIN_ID, "conta-do-admin");
  const adminExpense = (await as(ADMIN_ID, () => db.query(INSERT_EXPENSE, ["other", helperAccount]))).rows[0];
  await as(ADMIN_ID, () => db.query(`insert into public.revenues (description, category, amount_cents, account_id) values ('Venda por fora', 'account_sale', 90000, $1)`, [helperAccount]));

  console.log("migrations aplicadas\n\najudante com a área Contas");
  const own = (await as(HELPER_ID, () => db.query(INSERT_EXPENSE, ["other", helperAccount]))).rows[0];
  check(own.created_by === HELPER_ID, "lança gasto na conta que anunciou e o banco guarda quem lançou");
  check((await errorOf(HELPER_ID, INSERT_EXPENSE, ["other", adminAccount])) !== null, "não lança em conta de outra pessoa");
  check((await errorOf(HELPER_ID, INSERT_EXPENSE, ["other", null])) !== null, "não lança despesa solta, sem conta");
  check((await errorOf(HELPER_ID, INSERT_EXPENSE, ["refund", helperAccount])) !== null, "não lança em outra categoria");
  const forged = `insert into public.expenses (description, category, amount_cents, account_id, created_by) values ('Gasto forjado', 'other', 100, $1, $2)`;
  check((await errorOf(HELPER_ID, forged, [helperAccount, ADMIN_ID])) !== null, "não lança em nome de outra pessoa");

  check((await countAs(HELPER_ID, "expenses")) === 1, "lê só o gasto que ele lançou");
  check((await countAs(HELPER_ID, "revenues")) === 0, "não lê receita nenhuma");
  await as(HELPER_ID, () => db.query(`update public.expenses set amount_cents = 1`));
  await as(HELPER_ID, () => db.query(`delete from public.expenses`));
  const { rows: kept } = await db.query(`select amount_cents from public.expenses where id = any($1::uuid[])`, [[own.id, adminExpense.id]]);
  check(kept.length === 2 && kept.every((row) => row.amount_cents === 5000), "não edita nem apaga gasto");

  console.log("\noutros acessos");
  check((await countAs(ADMIN_ID, "expenses")) === 2, "admin vê o gasto do ajudante no Financeiro");
  check((await errorOf(ORDERS_ID, INSERT_EXPENSE, ["other", helperAccount])) !== null, "ajudante sem a área Contas não lança");
  check((await errorOf(null, INSERT_EXPENSE, ["other", helperAccount])) !== null, "visitante não lança");

  console.log(failures === 0 ? "\ntudo certo" : `\n${failures} falha(s)`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
