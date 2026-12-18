// Testa a migration affiliate_intro_video num Postgres em memória: o Jota (permissão partners) grava o link do vídeo,
// o afiliado e o visitante leem, link sem https é recusado e só a equipe consegue alterar.
// Uso: npm run db:test:affiliate-video
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");
const ADMIN_ID = "00000000-0000-0000-0000-00000000a001";
const ADMIN_SESSION = "00000000-0000-0000-0000-0000000005a1";
const OUTSIDER_ID = "00000000-0000-0000-0000-00000000b001";
const OUTSIDER_SESSION = "00000000-0000-0000-0000-0000000005b1";
const SESSION_OF = { [ADMIN_ID]: ADMIN_SESSION, [OUTSIDER_ID]: OUTSIDER_SESSION };
const VIDEO = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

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

async function errorOf(fn) {
  try {
    await fn();
    return "";
  } catch (error) {
    return String(error.message ?? error);
  }
}

const videoNow = async () => (await db.query(`select intro_video_url from public.affiliate_program`)).rows[0].intro_video_url;
const setVideo = (userId, url) => as(userId, () => db.query(`update public.affiliate_program set intro_video_url = $1`, [url]));

await db.exec(SUPABASE_STUBS);
for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
await db.exec(`
  insert into auth.users (id, email) values ('${ADMIN_ID}', 'jota@exemplo.com'), ('${OUTSIDER_ID}', 'curioso@exemplo.com');
  insert into public.admin_users (user_id) values ('${ADMIN_ID}');
  insert into auth.sessions (id, user_id) values ('${ADMIN_SESSION}', '${ADMIN_ID}'), ('${OUTSIDER_SESSION}', '${OUTSIDER_ID}');
`);

console.log("Vídeo explicativo do afiliado");
const registered = await db.query(`select 1 from supabase_migrations.schema_migrations where version = '20270221120000'`);
check(registered.rows.length === 1, "migration registrada em schema_migrations");
check((await videoNow()) === null, "começa sem vídeo");
check((await errorOf(() => setVideo(ADMIN_ID, VIDEO))) === "", "o Jota grava o link do vídeo");
check((await videoNow()) === VIDEO, "o link fica salvo");
const anonRead = await as(null, () => db.query(`select intro_video_url from public.affiliate_program`));
check(anonRead.rows[0]?.intro_video_url === VIDEO, "visitante e afiliado leem o link");
check((await errorOf(() => setVideo(ADMIN_ID, "http://youtube.com/watch?v=x"))) !== "", "link sem https é recusado");
check((await errorOf(() => setVideo(ADMIN_ID, `https://${"a".repeat(500)}`))) !== "", "link com mais de 500 caracteres é recusado");
await setVideo(OUTSIDER_ID, "https://vimeo.com/1");
check((await videoNow()) === VIDEO, "quem não é da equipe não consegue trocar o vídeo");
check((await errorOf(() => setVideo(ADMIN_ID, null))) === "" && (await videoNow()) === null, "o Jota apaga o vídeo deixando em branco");

if (failures > 0) {
  console.error(`\n${failures} verificação(ões) falharam.`);
  process.exit(1);
}
console.log("\nTudo certo.");
