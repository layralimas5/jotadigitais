// Testa o interruptor "Parceiros fornecedores" (migration supplier_partners_toggle) num Postgres em memória: começa
// desligado, quem lê e quem liga, e que ligar e desligar não mexe em conta nem em parceiro.
// Uso: npm run db:test:supplier-partners
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");

const ADMIN_ID = "00000000-0000-0000-0000-00000000a001";
const ADMIN_SESSION = "00000000-0000-0000-0000-0000000005a1";
/** Ajudante com Parceiros e Contas, sem Site: vê o parceiro, mas não liga nem desliga o recurso. */
const HELPER_ID = "00000000-0000-0000-0000-00000000c003";
const HELPER_SESSION = "00000000-0000-0000-0000-0000000005c3";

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

const readFlag = async (userId) =>
  (await as(userId, () => db.query(`select supplier_partners_enabled as enabled from public.store_settings where id`))).rows[0]?.enabled;

/** Linhas que o update alcançou: a RLS não dá erro, só deixa de fora quem não pode. */
const setFlag = async (userId, enabled) =>
  (await as(userId, () => db.query(`update public.store_settings set supplier_partners_enabled = $1 where id returning id`, [enabled]))).rows.length;

async function main() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com'), ('${HELPER_ID}', 'ajudante@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into public.admin_users (user_id, name, role, permissions) values ('${HELPER_ID}', 'Ajudante', 'helper', '{partners,accounts}');
    insert into auth.sessions (id, user_id) values ('${ADMIN_SESSION}', '${ADMIN_ID}'), ('${HELPER_SESSION}', '${HELPER_ID}');
  `);
  console.log("migrations aplicadas\n\nparceiros fornecedores");

  check((await readFlag(ADMIN_ID)) === false, "começa desligado");
  check((await readFlag(null)) === false, "visitante lê a flag como o resto da linha (nada sensível)");
  check((await readFlag(HELPER_ID)) === false, "ajudante lê a flag (a ficha da conta decide o campo por ela)");

  const { rows: seeded } = await as(ADMIN_ID, () =>
    db.query(`
      with partner as (
        insert into public.partners (name, commission_percent) values ('Fornecedora Teste', 30) returning id
      )
      insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats, partner_id)
      select 'conta-da-fornecedora', 'tiktok', 'Conta da Fornecedora', '@fornecedora', 1200, 50000, '{"likes": 10, "following": 0}', id
      from partner
      returning id, partner_id`),
  );
  const [account] = seeded;
  check(Boolean(account?.partner_id), "conta ligada a parceiro com o recurso desligado continua com ele");

  check((await setFlag(null, true)) === 0, "visitante não liga");
  check((await setFlag(HELPER_ID, true)) === 0, "ajudante sem a área Site não liga");
  check((await readFlag(ADMIN_ID)) === false, "continua desligado depois das tentativas barradas");

  check((await setFlag(ADMIN_ID, true)) === 1, "admin liga");
  check((await readFlag(ADMIN_ID)) === true, "fica ligado");
  check((await setFlag(ADMIN_ID, false)) === 1, "admin desliga de novo");

  const { rows: after } = await db.query(
    `select a.partner_id, p.commission_percent from public.accounts a join public.partners p on p.id = a.partner_id where a.id = $1`,
    [account.id],
  );
  check(after[0]?.partner_id === account.partner_id && Number(after[0]?.commission_percent) === 30, "ligar e desligar não mexe na conta nem na comissão");

  const { rows: settings } = await db.query(`select whatsapp_number, instagram_handle, guarantee_days from public.store_settings`);
  check(settings.length === 1 && settings[0].instagram_handle === "@jotadigitais", "as outras configurações da loja seguem iguais");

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
