// Testa a ouvidoria num Postgres em memória. Elogios no site (migration site_feedback_public_praise): só elogio vai
// para o site, quem põe e tira, e o que o visitante lê (primeiro nome, nunca sobrenome nem WhatsApp). Encaminhar para
// a desenvolvedora (migration site_feedback_forward): quem encaminha, o aviso dela e desfazer.
// Uso: npm run db:test:public-praise
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");

const ADMIN_ID = "00000000-0000-0000-0000-00000000a001";
const ADMIN_SESSION = "00000000-0000-0000-0000-0000000005a1";
/** Ajudante sem a área Clientes: não lê nem publica a ouvidoria. */
const SITE_HELPER_ID = "00000000-0000-0000-0000-00000000c001";
const SITE_HELPER_SESSION = "00000000-0000-0000-0000-0000000005c1";

const SESSION_OF = { [ADMIN_ID]: ADMIN_SESSION, [SITE_HELPER_ID]: SITE_HELPER_SESSION };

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

/** Devolve a mensagem do erro, ou nulo se o comando passou. */
async function errorOf(userId, sql, params) {
  try {
    await as(userId, () => db.query(sql, params));
    return null;
  } catch (error) {
    return String(error?.message);
  }
}

const touched = async (userId, sql, params) => (await as(userId, () => db.query(sql, params))).rows.length;
const praiseSeenBy = async (userId) => (await as(userId, () => db.query(`select * from public.list_public_praise()`))).rows;

async function main() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com'), ('${SITE_HELPER_ID}', 'site@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into public.admin_users (user_id, name, role, permissions) values ('${SITE_HELPER_ID}', 'Ajudante do site', 'helper', '{site}');
    insert into auth.sessions (id, user_id) values ('${ADMIN_SESSION}', '${ADMIN_ID}'), ('${SITE_HELPER_SESSION}', '${SITE_HELPER_ID}');
    insert into public.site_feedback (id, kind, message, name, whatsapp) values
      ('00000000-0000-0000-0000-0000000f0001', 'praise', 'Recebi a conta em poucos minutos.', '  Maria   Clara  Souza ', '84912345678'),
      ('00000000-0000-0000-0000-0000000f0002', 'praise', 'Atendimento muito rápido, recomendo.', null, null),
      ('00000000-0000-0000-0000-0000000f0003', 'praise', 'Elogio que o Jota não publicou.', 'Pedro Lima', null),
      ('00000000-0000-0000-0000-0000000f0004', 'complaint', 'Demorei para ter resposta.', 'Ana Paula', null);
  `);
  console.log("migrations aplicadas\n\nquem põe no site");

  const publish = `update public.site_feedback set published_at = now() where id = $1 returning id`;
  check((await praiseSeenBy(null)).length === 0, "nada publicado: o site não mostra elogio nenhum");
  check((await touched(SITE_HELPER_ID, publish, ["00000000-0000-0000-0000-0000000f0001"])) === 0, "ajudante sem Clientes não põe elogio no site");
  check((await errorOf(null, publish, ["00000000-0000-0000-0000-0000000f0001"])) !== null, "visitante não põe elogio no site");
  check((await touched(ADMIN_ID, publish, ["00000000-0000-0000-0000-0000000f0001"])) === 1, "admin põe elogio no site");
  check((await touched(ADMIN_ID, publish, ["00000000-0000-0000-0000-0000000f0002"])) === 1, "admin põe elogio anônimo no site");
  check(
    /site_feedback_published_praise_check/.test((await errorOf(ADMIN_ID, publish, ["00000000-0000-0000-0000-0000000f0004"])) ?? ""),
    "reclamação não vai para o site",
  );
  check(
    (await errorOf(ADMIN_ID, `update public.site_feedback set message = 'trocada' where id = $1`, ["00000000-0000-0000-0000-0000000f0001"])) !== null,
    "o painel continua sem poder mudar a mensagem do visitante",
  );

  console.log("\no que o visitante lê");
  const seen = await praiseSeenBy(null);
  check(seen.length === 2, "o site mostra só os dois elogios publicados");
  const maria = seen.find((row) => row.id === "00000000-0000-0000-0000-0000000f0001");
  check(maria?.first_name === "Maria", "aparece só o primeiro nome (sem sobrenome, sem espaços sobrando)");
  check(seen.find((row) => row.id === "00000000-0000-0000-0000-0000000f0002")?.first_name === null, "elogio sem nome sai sem nome");
  check(
    seen.every((row) => JSON.stringify(Object.keys(row).sort()) === JSON.stringify(["first_name", "id", "message", "published_at"])),
    "a leitura não devolve nome completo nem WhatsApp",
  );
  check((await errorOf(null, `select name from public.site_feedback`)) !== null, "visitante continua sem ler a tabela da ouvidoria");

  console.log("\ntirar do site");
  const unpublish = `update public.site_feedback set published_at = null where id = $1 returning id`;
  check((await touched(ADMIN_ID, unpublish, ["00000000-0000-0000-0000-0000000f0001"])) === 1, "admin tira o elogio do site");
  check((await praiseSeenBy(null)).length === 1, "o elogio tirado some do site");

  console.log("\nencaminhar para a desenvolvedora");
  const forward = `select public.forward_site_feedback($1, $2)`;
  const COMPLAINT = "00000000-0000-0000-0000-0000000f0004";
  const developerNotices = async () =>
    (await db.query(`select title, body from public.notifications where recipient_role = 'developer' and link = '/admin/ouvidoria'`)).rows;
  check((await errorOf(null, forward, [COMPLAINT, true])) !== null, "visitante não encaminha");
  check(/not_allowed/.test((await errorOf(SITE_HELPER_ID, forward, [COMPLAINT, true])) ?? ""), "ajudante sem Clientes não encaminha");
  check((await errorOf(ADMIN_ID, forward, [COMPLAINT, true])) === null, "admin encaminha a mensagem");
  const { rows: forwarded } = await db.query(`select status, forwarded_at from public.site_feedback where id = $1`, [COMPLAINT]);
  check(forwarded[0].forwarded_at !== null && forwarded[0].status === "read", "a mensagem fica encaminhada e passa de nova para lida");
  const notices = await developerNotices();
  check(notices.length === 1, "a desenvolvedora recebe um aviso no sininho");
  check(notices[0]?.body === "Demorei para ter resposta." && !/Ana/.test(JSON.stringify(notices[0])), "o aviso leva a mensagem, sem o nome de quem escreveu");
  await as(ADMIN_ID, () => db.query(forward, [COMPLAINT, true]));
  check((await developerNotices()).length === 1, "encaminhar de novo não repete o aviso");
  await as(ADMIN_ID, () => db.query(forward, [COMPLAINT, false]));
  const { rows: undone } = await db.query(`select forwarded_at from public.site_feedback where id = $1`, [COMPLAINT]);
  check(undone[0].forwarded_at === null, "desfazer tira o encaminhamento");
  check(
    /feedback_not_found/.test((await errorOf(ADMIN_ID, forward, ["00000000-0000-0000-0000-0000000f0999", true])) ?? ""),
    "mensagem que não existe dá erro",
  );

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
