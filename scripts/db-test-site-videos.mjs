// Testa o bucket do vídeo do topo (migration site_videos) num Postgres em memória: limite e tipos do bucket, que o
// bucket das imagens não mudou e quem pode enviar, trocar e apagar (só quem edita o Site).
// Uso: npm run db:test:site-videos
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");

const ADMIN_ID = "00000000-0000-0000-0000-00000000a001";
const ADMIN_SESSION = "00000000-0000-0000-0000-0000000005a1";
/** Ajudante com a área Site: edita textos, imagens e o vídeo do site. */
const SITE_HELPER_ID = "00000000-0000-0000-0000-00000000c001";
const SITE_HELPER_SESSION = "00000000-0000-0000-0000-0000000005c1";
/** Ajudante só com Contas: sobe foto de conta no bucket media, mas não mexe no vídeo do site. */
const ACCOUNTS_HELPER_ID = "00000000-0000-0000-0000-00000000c002";
const ACCOUNTS_HELPER_SESSION = "00000000-0000-0000-0000-0000000005c2";

const SESSION_OF = {
  [ADMIN_ID]: ADMIN_SESSION,
  [SITE_HELPER_ID]: SITE_HELPER_SESSION,
  [ACCOUNTS_HELPER_ID]: ACCOUNTS_HELPER_SESSION,
};

const MB = 1024 * 1024;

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

/** A RLS barra o insert com erro; devolve se passou. */
async function uploads(userId, bucket, name) {
  try {
    await as(userId, () => db.query(`insert into storage.objects (bucket_id, name) values ($1, $2)`, [bucket, name]));
    return true;
  } catch (error) {
    if (/row-level security/.test(String(error?.message))) return false;
    throw error;
  }
}

/** Linhas que o comando alcançou: em update e delete a RLS não dá erro, só deixa de fora o que a pessoa não pode. */
const touched = async (userId, sql, params) => (await as(userId, () => db.query(sql, params))).rows.length;

async function main() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into auth.users (id, email) values
      ('${ADMIN_ID}', 'jota@exemplo.com'),
      ('${SITE_HELPER_ID}', 'site@exemplo.com'),
      ('${ACCOUNTS_HELPER_ID}', 'contas@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into public.admin_users (user_id, name, role, permissions) values
      ('${SITE_HELPER_ID}', 'Ajudante do site', 'helper', '{site}'),
      ('${ACCOUNTS_HELPER_ID}', 'Ajudante das contas', 'helper', '{accounts}');
    insert into auth.sessions (id, user_id) values
      ('${ADMIN_SESSION}', '${ADMIN_ID}'),
      ('${SITE_HELPER_SESSION}', '${SITE_HELPER_ID}'),
      ('${ACCOUNTS_HELPER_SESSION}', '${ACCOUNTS_HELPER_ID}');
  `);
  console.log("migrations aplicadas\n\nbucket do vídeo do topo");

  const { rows: buckets } = await db.query(`select id, public, file_size_limit, allowed_mime_types from storage.buckets order by id`);
  const videos = buckets.find((bucket) => bucket.id === "site-videos");
  check(videos?.public === true, "bucket site-videos é público (o site lê o vídeo pelo link)");
  check(Number(videos?.file_size_limit) === 20 * MB, "limite de 20 MB por vídeo");
  check(JSON.stringify(videos?.allowed_mime_types) === JSON.stringify(["video/mp4", "video/webm"]), "aceita só MP4 e WebM");
  const media = buckets.find((bucket) => bucket.id === "media");
  check(
    Number(media?.file_size_limit) === 3 * MB && JSON.stringify(media?.allowed_mime_types) === JSON.stringify(["image/webp", "image/jpeg", "image/png"]),
    "bucket media continua só com imagens de até 3 MB",
  );

  console.log("\nquem envia");
  check(!(await uploads(null, "site-videos", "hero/visitante.mp4")), "visitante não envia vídeo");
  check(!(await uploads(ACCOUNTS_HELPER_ID, "site-videos", "hero/contas.mp4")), "ajudante só com Contas não envia vídeo");
  check(await uploads(SITE_HELPER_ID, "site-videos", "hero/ajudante.mp4"), "ajudante com Site envia vídeo");
  check(await uploads(ADMIN_ID, "site-videos", "hero/jota.mp4"), "admin envia vídeo");
  check(await uploads(ACCOUNTS_HELPER_ID, "media", "accounts/foto.webp"), "ajudante com Contas segue subindo foto no bucket media");

  console.log("\nquem lista, troca e apaga");
  const listedBy = async (userId) => (await as(userId, () => db.query(`select name from storage.objects where bucket_id = 'site-videos'`))).rows.length;
  check((await listedBy(null)) === 0, "visitante não lista os arquivos (assiste só pelo link público)");
  check((await listedBy(ACCOUNTS_HELPER_ID)) === 0, "ajudante só com Contas não lista os vídeos");
  check((await listedBy(SITE_HELPER_ID)) === 2, "ajudante com Site lista os vídeos");

  const rename = `update storage.objects set name = $2 where bucket_id = 'site-videos' and name = $1 returning id`;
  check((await touched(ACCOUNTS_HELPER_ID, rename, ["hero/jota.mp4", "hero/trocado.mp4"])) === 0, "ajudante só com Contas não troca vídeo");
  check((await touched(SITE_HELPER_ID, rename, ["hero/jota.mp4", "hero/trocado.mp4"])) === 1, "ajudante com Site troca vídeo");

  const remove = `delete from storage.objects where bucket_id = 'site-videos' and name = $1 returning id`;
  check((await touched(null, remove, ["hero/ajudante.mp4"])) === 0, "visitante não apaga vídeo");
  check((await touched(ACCOUNTS_HELPER_ID, remove, ["hero/ajudante.mp4"])) === 0, "ajudante só com Contas não apaga vídeo");
  check((await touched(ADMIN_ID, remove, ["hero/ajudante.mp4"])) === 1, "admin apaga vídeo");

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
