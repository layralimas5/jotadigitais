// Testa a mensagem de cada tag na descrição da conta (migration account_tag_messages) num Postgres em memória:
// a página da conta (anon) lê, só quem tem acesso a Contas grava, as checagens de chave e tamanho valem e apagar a
// tag (delete_account_tag) apaga a mensagem dela junto. Uso: npm run db:test:tag-messages
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");
const ADMIN_ID = "00000000-0000-0000-0000-00000000a001";
const STRANGER_ID = "00000000-0000-0000-0000-00000000b002";
const SESSION_OF = {
  [ADMIN_ID]: "00000000-0000-0000-0000-0000000005a1",
  [STRANGER_ID]: "00000000-0000-0000-0000-0000000005b2",
};

const db = new PGlite({ extensions: { pgcrypto } });
let failures = 0;

function check(condition, message) {
  if (condition) console.log(`  ok  ${message}`);
  else {
    failures += 1;
    console.error(`  FALHOU  ${message}`);
  }
}

async function as(role, userId, fn) {
  const claims = userId ? JSON.stringify({ sub: userId, aal: "aal1", session_id: SESSION_OF[userId] }) : "";
  await db.exec("reset role;");
  await db.query(
    `select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false), set_config('request.headers', '', false)`,
    [userId ?? "", claims],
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

const asAdmin = (fn) => as("authenticated", ADMIN_ID, fn);
const asAnon = (fn) => as("anon", null, fn);
const upsert = (key, message) =>
  db.query(
    `insert into public.account_tag_messages (tag_key, message) values ($1, $2)
     on conflict (tag_key) do update set message = excluded.message`,
    [key, message],
  );

async function main() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  }
  await db.exec(`
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com'), ('${STRANGER_ID}', 'x@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into auth.sessions (id, user_id) values ('${SESSION_OF[ADMIN_ID]}', '${ADMIN_ID}'), ('${SESSION_OF[STRANGER_ID]}', '${STRANGER_ID}');
  `);
  console.log("migrations aplicadas\n\nmensagens das tags na descrição");

  await asAdmin(() => upsert("tag:afiliados shopee", "Conta pronta para afiliados da Shopee."));
  await asAdmin(() => upsert("fixed:monetized", "Já recebe pela monetização."));
  await asAdmin(() => upsert("tag:afiliados shopee", "Perfeita para afiliados da Shopee: {seguidores} seguidores."));
  const read = await asAnon(() => db.query(`select tag_key, message from public.account_tag_messages order by tag_key`));
  check(read.rows.length === 2 && read.rows[1].message.startsWith("Perfeita"), "página da conta (anon) lê as mensagens e salvar de novo troca o texto");

  check(await rejects(() => asAnon(() => upsert("tag:live", "Oi")), /permission denied|row-level security/), "visitante não grava mensagem");
  check(
    await rejects(() => asAnon(() => db.query(`update public.account_tag_messages set message = 'x'`)), /permission denied|row-level security/),
    "visitante não edita mensagem",
  );
  check(await rejects(() => asAnon(() => db.query(`delete from public.account_tag_messages`)), /permission denied|row-level security/), "visitante não apaga mensagem");
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => upsert("tag:live", "Oi")), /row-level security/),
    "usuário sem acesso a Contas não grava mensagem",
  );
  const strangerDelete = await as("authenticated", STRANGER_ID, () => db.query(`delete from public.account_tag_messages returning tag_key`));
  check(strangerDelete.rows.length === 0, "usuário sem acesso a Contas não apaga mensagem");
  check(await rejects(() => asAdmin(() => upsert("tag:live", "   ")), /account_tag_messages_message/), "mensagem em branco é recusada");
  check(await rejects(() => asAdmin(() => upsert("tag:live", "x".repeat(1001))), /account_tag_messages_message/), "mensagem acima de 1000 letras é recusada");
  check(await rejects(() => asAdmin(() => upsert("tag:Live", "Oi")), /account_tag_messages_key/), "chave com maiúscula é recusada");
  check(await rejects(() => asAdmin(() => upsert("fixed:outra", "Oi")), /account_tag_messages_key/), "tag fixa desconhecida é recusada");

  await asAdmin(() =>
    db.query(
      `insert into public.accounts (slug, platform, display_name, handle, followers, price_cents, stats, tags)
       values ('achadinhos', 'tiktok', 'Achadinhos', '@achadinhos', 1259, 37000, '{"likes": 10, "following": 0}', '{"Afiliados Shopee"}')`,
    ),
  );
  await asAdmin(() => upsert("tag:live", "Faz live."));
  await asAdmin(() => db.query(`insert into public.account_tag_colors (tag_key, color) values ('tag:afiliados shopee', '#ff3d8b')`));
  const changed = await asAdmin(() => db.query(`select public.delete_account_tag('Afiliados  Shopee') as n`));
  const left = await db.query(`select tag_key from public.account_tag_messages order by tag_key`);
  const colors = await db.query(`select count(*)::int as n from public.account_tag_colors where tag_key = 'tag:afiliados shopee'`);
  const tags = await db.query(`select tags from public.accounts where slug = 'achadinhos'`);
  check(changed.rows[0].n === 1 && tags.rows[0].tags.length === 0, "apagar a tag tira ela da conta");
  check(left.rows.map((row) => row.tag_key).join(",") === "fixed:monetized,tag:live", "apagar a tag apaga a mensagem dela e deixa as outras");
  check(colors.rows[0].n === 0, "apagar a tag segue apagando a cor dela");
  check(await rejects(() => asAnon(() => db.query(`select public.delete_account_tag('live')`)), /permission denied/), "visitante não apaga tag");

  console.log(failures === 0 ? "\ntudo certo" : `\n${failures} checagem(ns) falharam`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
