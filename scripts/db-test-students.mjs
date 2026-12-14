// Testa a área do aluno (migration student_area) num Postgres em memória: quem lê e grava o quê,
// aula trancada sem vídeo, acesso vencido ou bloqueado e progresso. Também confere o "Ver como aluno": a desenvolvedora
// lê as tabelas pelo painel e o domínio (src/domain/course.ts) monta a mesma visão que as funções student_* do banco.
// Uso: npm run db:test:students (Node 22.18+ importa o TypeScript do domínio direto).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { studentCourseOf, studentLessonOf, studentMeOf } from "../src/domain/course.ts";
import { SUPABASE_STUBS } from "./db-test-env.mjs";

const MIGRATIONS_DIR = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");

const ADMIN_ID = "00000000-0000-0000-0000-00000000a001";
const STUDENT_ID = "00000000-0000-0000-0000-00000000c003";
const EXPIRED_ID = "00000000-0000-0000-0000-00000000c004";
const BLOCKED_ID = "00000000-0000-0000-0000-00000000c005";
const STRANGER_ID = "00000000-0000-0000-0000-00000000b002";
const ADMIN_SESSION = "00000000-0000-0000-0000-0000000005a1";
const DEVELOPER_ID = "00000000-0000-0000-0000-00000000d001";
const HELPER_ID = "00000000-0000-0000-0000-00000000d002";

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
  const claims = userId ? JSON.stringify({ sub: userId, aal: "aal1", session_id: userId === ADMIN_ID ? ADMIN_SESSION : userId }) : "";
  await db.exec("reset role;");
  await db.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [userId ?? "", claims]);
  if (role !== "postgres") await db.exec(`set role ${role};`);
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

const one = async (role, userId, sql, params = []) => (await as(role, userId, () => db.query(sql, params))).rows[0];

// ---------------------------------------------------------------------------
// "Ver como aluno": leitura pelo painel + regras do domínio = o que o banco mostra ao aluno
// ---------------------------------------------------------------------------

const iso = (value) => (value === null || value === undefined ? null : new Date(value).toISOString());
const timeOrNull = (value) => (value ? new Date(value).getTime() : null);

/** As tabelas do curso como o painel lê (mesmos campos do adaptador Supabase). */
async function previewSourceAs(userId, studentId) {
  return as("authenticated", userId, async () => {
    const modules = (await db.query(`select * from public.course_modules`)).rows.map((row) => ({
      id: row.id, title: row.title, description: row.description, position: row.position, hidden: row.hidden, createdAt: iso(row.created_at),
    }));
    const lessons = (await db.query(`select * from public.course_lessons`)).rows.map((row) => ({
      id: row.id, moduleId: row.module_id, title: row.title, description: row.description, videoUrl: row.video_url, durationMinutes: row.duration_minutes,
      position: row.position, hidden: row.hidden, isSample: row.is_sample, releaseAt: iso(row.release_at), releaseAfterDays: row.release_after_days, createdAt: iso(row.created_at),
    }));
    const materials = (await db.query(`select * from public.course_materials`)).rows.map((row) => ({
      id: row.id, lessonId: row.lesson_id, kind: row.kind, title: row.title, url: row.url, path: row.path, position: row.position,
    }));
    const announcements = (await db.query(`select * from public.course_announcements`)).rows.map((row) => ({
      id: row.id, title: row.title, body: row.body, pinned: row.pinned, createdAt: iso(row.created_at),
    }));
    const progress = (await db.query(`select * from public.lesson_progress where user_id = $1`, [studentId])).rows.map((row) => ({
      userId: row.user_id, lessonId: row.lesson_id, completedAt: iso(row.completed_at), lastViewedAt: iso(row.last_viewed_at),
    }));
    const students = (await db.query(`select * from public.students where user_id = $1`, [studentId])).rows.map((row) => ({
      userId: row.user_id, name: row.name, email: row.email, whatsapp: row.whatsapp, status: row.status, accessUntil: iso(row.access_until),
      grantedAt: iso(row.granted_at), source: row.source, note: row.note, lastSeenAt: iso(row.last_seen_at),
    }));
    return { source: { modules, lessons, materials, announcements, progress }, student: students[0] ?? null };
  });
}

/** O que importa na tela, com as datas como instante (o banco e o JavaScript escrevem a data de jeitos diferentes). */
const courseShape = (course) => ({
  modules: course.modules.map((module) => ({
    id: module.id,
    title: module.title,
    lessons: module.lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      durationMinutes: lesson.durationMinutes,
      releaseAt: timeOrNull(lesson.releaseAt),
      createdAt: timeOrNull(lesson.createdAt),
      completedAt: timeOrNull(lesson.completedAt),
      lastViewedAt: timeOrNull(lesson.lastViewedAt),
      materialCount: lesson.materialCount,
    })),
  })),
  announcements: course.announcements.map((announcement) => announcement.id),
});

const lessonShape = (lesson) =>
  lesson.locked
    ? { id: lesson.id, locked: true, releaseAt: timeOrNull(lesson.releaseAt) }
    : { id: lesson.id, locked: false, title: lesson.title, videoUrl: lesson.videoUrl, completedAt: timeOrNull(lesson.completedAt), materials: lesson.materials.map((material) => material.id) };

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function checkStudentPreview(openLesson, dripLesson, datedLesson, hiddenLesson) {
  console.log("\nver como aluno (desenvolvedora)");
  await db.exec(`
    insert into auth.users (id, email) values ('${DEVELOPER_ID}', 'dev@exemplo.com'), ('${HELPER_ID}', 'ajudante@exemplo.com');
    insert into public.admin_users (user_id, role) values ('${DEVELOPER_ID}', 'developer');
    insert into public.admin_users (user_id, role, permissions) values ('${HELPER_ID}', 'helper', '{}');
    insert into auth.sessions (id, user_id) values ('${DEVELOPER_ID}', '${DEVELOPER_ID}'), ('${HELPER_ID}', '${HELPER_ID}');
  `);
  await as("authenticated", STUDENT_ID, () => db.query(`select public.student_mark_lesson($1, true)`, [openLesson]));

  const { source, student } = await previewSourceAs(DEVELOPER_ID, STUDENT_ID);
  check(student !== null && source.lessons.length === 5 && source.progress.length === 1, "desenvolvedora lê curso, aluno e progresso dele pelo painel");
  const preview = studentCourseOf(source, student);
  const real = (await one("authenticated", STUDENT_ID, `select public.student_course() as c`)).c;
  check(same(courseShape(preview), courseShape(real)), "Ver como aluno monta o mesmo curso que o banco mostra ao aluno (liberação, progresso, mural)");

  for (const [lessonId, label] of [
    [openLesson, "aula liberada"],
    [dripLesson, "aula por dias"],
    [datedLesson, "aula por data"],
  ]) {
    const mine = studentLessonOf(source, student, lessonId);
    const theirs = (await one("authenticated", STUDENT_ID, `select public.student_lesson($1) as l`, [lessonId])).l;
    check(same(lessonShape(mine), lessonShape(theirs)), `Ver como aluno: ${label} igual ao banco`);
  }
  check(studentLessonOf(source, student, hiddenLesson) === null, "Ver como aluno: aula escondida não existe para o aluno");

  for (const id of [STUDENT_ID, EXPIRED_ID, BLOCKED_ID]) {
    const view = await previewSourceAs(DEVELOPER_ID, id);
    const real = (await one("authenticated", id, `select public.student_me() as me`)).me;
    const mine = studentMeOf(view.student);
    check(mine.access === real.access && mine.name === real.name && timeOrNull(mine.accessUntil) === timeOrNull(real.accessUntil), `Ver como aluno: ficha e situação iguais ao banco (${real.access})`);
  }

  console.log("\nver como aluno: quem não pode");
  const helperView = await previewSourceAs(HELPER_ID, STUDENT_ID);
  check(helperView.student === null && helperView.source.progress.length === 0 && helperView.source.lessons.length === 0, "ajudante não lê aluno, aulas nem progresso");
  const strangerView = await previewSourceAs(STRANGER_ID, STUDENT_ID);
  check(strangerView.student === null && strangerView.source.progress.length === 0, "logado comum não lê aluno nem progresso");
  const otherStudent = await previewSourceAs(EXPIRED_ID, STUDENT_ID);
  check(otherStudent.student === null && otherStudent.source.progress.length === 0, "um aluno não lê a ficha nem o progresso de outro");
  check(
    await rejects(() => as("anon", null, () => db.query(`select user_id from public.lesson_progress`)), /permission denied/),
    "visitante não lê progresso",
  );
  check(
    await rejects(() => as("anon", null, () => db.query(`select user_id from public.students`)), /permission denied/),
    "visitante não lê alunos",
  );
}

async function main() {
  await db.exec(SUPABASE_STUBS);
  for (const file of readdirSync(MIGRATIONS_DIR).sort()) await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec(`
    insert into auth.users (id, email) values
      ('${ADMIN_ID}', 'jota@exemplo.com'), ('${STUDENT_ID}', 'aluna@exemplo.com'), ('${EXPIRED_ID}', 'vencido@exemplo.com'),
      ('${BLOCKED_ID}', 'bloqueado@exemplo.com'), ('${STRANGER_ID}', 'x@exemplo.com');
    insert into public.admin_users (user_id) values ('${ADMIN_ID}');
    insert into auth.sessions (id, user_id) values ('${ADMIN_SESSION}', '${ADMIN_ID}');
  `);

  console.log("\nconteúdo pelo painel");
  const moduleRow = await one("authenticated", ADMIN_ID, `insert into public.course_modules (title, position) values ('Comece por aqui', 0) returning id`);
  const hiddenModule = await one("authenticated", ADMIN_ID, `insert into public.course_modules (title, position, hidden) values ('Rascunho', 1, true) returning id`);
  check(Boolean(moduleRow?.id), "admin cria módulo");
  const lessons = await as("authenticated", ADMIN_ID, () =>
    db.query(
      `insert into public.course_lessons (module_id, title, video_url, position, is_sample, release_after_days, release_at, hidden) values
         ($1, 'Aula aberta', 'https://youtu.be/abc', 0, true, null, null, false),
         ($1, 'Aula daqui a 7 dias', 'https://youtu.be/def', 1, false, 7, null, false),
         ($1, 'Aula escondida', 'https://youtu.be/ghi', 2, false, null, null, true),
         ($2, 'Aula de módulo escondido', 'https://youtu.be/jkl', 0, true, null, null, false),
         ($1, 'Aula em data futura', 'https://youtu.be/mno', 3, false, null, now() + interval '3 days', false)
       returning id, title`,
      [moduleRow.id, hiddenModule.id],
    ),
  );
  const [openLesson, dripLesson, hiddenLesson, hiddenModuleLesson, datedLesson] = lessons.rows.map((row) => row.id);
  check(lessons.rows.length === 5, "admin cria aulas");
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`insert into public.course_lessons (module_id, title, video_url) values ($1, 'X', 'http://inseguro.com')`, [moduleRow.id])), /check/),
    "banco recusa vídeo sem https",
  );
  await as("authenticated", ADMIN_ID, () =>
    db.query(`insert into public.course_materials (lesson_id, kind, title, url) values ($1, 'link', 'Checklist', 'https://exemplo.com')`, [openLesson]),
  );
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`insert into public.course_materials (lesson_id, kind, title, url) values ($1, 'file', 'PDF', 'https://x.com')`, [openLesson])), /check/),
    "material de arquivo exige caminho, não link",
  );
  await as("authenticated", ADMIN_ID, () => db.query(`insert into public.course_announcements (title, body, pinned) values ('Bem-vindos', 'Primeiro recado', true)`));

  console.log("\nquem não é admin");
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`insert into public.course_modules (title) values ('Invasor')`)), /row-level security|permission denied/),
    "logado comum não cria módulo",
  );
  check((await as("authenticated", STRANGER_ID, () => db.query(`select id from public.course_lessons`))).rows.length === 0, "logado comum não lê as aulas direto (nem o vídeo)");
  check((await as("anon", null, () => db.query(`select id from public.course_lessons`).catch(() => ({ rows: [] })))).rows.length === 0, "visitante não lê as aulas direto");
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`select public.student_course()`)), /forbidden/),
    "quem não é aluno não abre o curso",
  );
  check((await one("authenticated", STRANGER_ID, `select public.student_me() as me`)).me === null, "student_me é nulo para quem não é aluno");
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`select public.auth_user_id_by_email('jota@exemplo.com')`)), /permission denied/),
    "navegador não procura login por e-mail",
  );

  console.log("\namostras");
  const samples = (await one("anon", null, `select public.course_samples() as s`)).s;
  check(samples.length === 1 && samples[0].title === "Aula aberta", "visitante vê só a amostra visível (módulo escondido fica de fora)");

  console.log("\nalunos (a Edge Function grava com a chave de serviço; aqui como postgres)");
  await db.exec(`
    insert into public.students (user_id, name, email, granted_at) values ('${STUDENT_ID}', 'Aluna Teste', 'aluna@exemplo.com', now() - interval '2 days');
    insert into public.students (user_id, name, email, access_until) values ('${EXPIRED_ID}', 'Vencido', 'vencido@exemplo.com', now() - interval '1 day');
    insert into public.students (user_id, name, email, status) values ('${BLOCKED_ID}', 'Bloqueado', 'bloqueado@exemplo.com', 'blocked');
  `);
  check(
    await rejects(() => as("authenticated", STRANGER_ID, () => db.query(`insert into public.students (user_id, name, email) values ($1, 'Eu', 'x@exemplo.com')`, [STRANGER_ID])), /permission denied|row-level security/),
    "ninguém se cadastra como aluno pelo navegador",
  );
  check((await as("authenticated", STUDENT_ID, () => db.query(`select user_id from public.students`))).rows.length === 0, "aluno não lê a lista de alunos");
  check(
    (await as("authenticated", STUDENT_ID, () => db.query(`update public.students set access_until = null, status = 'active' where user_id = $1 returning user_id`, [EXPIRED_ID]))).rows.length === 0,
    "aluno não mexe em prazo",
  );

  const me = (await one("authenticated", STUDENT_ID, `select public.student_me() as me`)).me;
  check(me?.access === "active" && me.name === "Aluna Teste", "aluno ativo vê a própria ficha");
  check((await one("authenticated", EXPIRED_ID, `select public.student_me() as me`)).me.access === "expired", "prazo vencido aparece como vencido");
  check((await one("authenticated", BLOCKED_ID, `select public.student_me() as me`)).me.access === "blocked", "bloqueado aparece como bloqueado");
  check(await rejects(() => as("authenticated", EXPIRED_ID, () => db.query(`select public.student_course()`)), /forbidden/), "vencido não abre o curso");
  check(await rejects(() => as("authenticated", BLOCKED_ID, () => db.query(`select public.student_lesson($1)`, [openLesson])), /forbidden/), "bloqueado não abre aula");

  console.log("\ncurso do aluno");
  const course = (await one("authenticated", STUDENT_ID, `select public.student_course() as c`)).c;
  const titles = course.modules.flatMap((module) => module.lessons.map((lesson) => lesson.title));
  check(course.modules.length === 1, "módulo escondido não aparece");
  check(!titles.includes("Aula escondida"), "aula escondida não aparece");
  check(titles.length === 3, "aparecem as 3 aulas visíveis (inclusive as trancadas, com a data)");
  check(!JSON.stringify(course).includes("youtu.be"), "o curso não manda link de vídeo nenhum");
  const drip = course.modules[0].lessons.find((lesson) => lesson.title === "Aula daqui a 7 dias");
  check(drip.releaseAt && new Date(drip.releaseAt) > new Date(), "aula por dias mostra quando libera (7 dias depois da liberação do aluno)");
  check(course.announcements.length === 1, "mural aparece para o aluno");
  check(course.modules[0].lessons.find((lesson) => lesson.title === "Aula aberta").materialCount === 1, "contagem de materiais");

  const open = (await one("authenticated", STUDENT_ID, `select public.student_lesson($1) as l`, [openLesson])).l;
  check(open.locked === false && open.videoUrl === "https://youtu.be/abc" && open.materials.length === 1, "aula liberada vem com vídeo e materiais");
  const locked = (await one("authenticated", STUDENT_ID, `select public.student_lesson($1) as l`, [dripLesson])).l;
  check(locked.locked === true && locked.videoUrl === undefined, "aula trancada por dias vem sem vídeo");
  const dated = (await one("authenticated", STUDENT_ID, `select public.student_lesson($1) as l`, [datedLesson])).l;
  check(dated.locked === true && !("videoUrl" in dated), "aula trancada por data vem sem vídeo");
  check(await rejects(() => as("authenticated", STUDENT_ID, () => db.query(`select public.student_lesson($1)`, [hiddenLesson])), /lesson_not_found/), "aula escondida não abre pelo id");
  check(await rejects(() => as("authenticated", STUDENT_ID, () => db.query(`select public.student_lesson($1)`, [hiddenModuleLesson])), /lesson_not_found/), "aula de módulo escondido não abre pelo id");

  console.log("\nprogresso");
  const done = (await one("authenticated", STUDENT_ID, `select public.student_mark_lesson($1, true) as at`, [openLesson])).at;
  check(done !== null, "aluno marca aula como assistida");
  check(await rejects(() => as("authenticated", STUDENT_ID, () => db.query(`select public.student_mark_lesson($1, true)`, [dripLesson])), /lesson_locked/), "não marca aula trancada");
  const after = (await one("authenticated", STUDENT_ID, `select public.student_course() as c`)).c;
  check(after.modules[0].lessons.find((lesson) => lesson.title === "Aula aberta").completedAt !== null, "curso mostra a aula concluída");
  check((await one("authenticated", STUDENT_ID, `select public.student_mark_lesson($1, false) as at`, [openLesson])).at === null, "aluno desmarca a aula");
  check(
    await rejects(() => as("authenticated", STUDENT_ID, () => db.query(`insert into public.lesson_progress (user_id, lesson_id, completed_at) values ($1, $2, now())`, [STUDENT_ID, dripLesson])), /permission denied/),
    "aluno não grava progresso direto na tabela",
  );
  const adminProgress = await as("authenticated", ADMIN_ID, () => db.query(`select user_id from public.lesson_progress`));
  check(adminProgress.rows.length === 1, "admin vê o progresso dos alunos");
  const seen = await as("authenticated", ADMIN_ID, () => db.query(`select last_seen_at from public.students where user_id = $1`, [STUDENT_ID]));
  check(seen.rows[0].last_seen_at !== null, "último acesso do aluno fica registrado");

  await checkStudentPreview(openLesson, dripLesson, datedLesson, hiddenLesson);

  console.log("\npainel mexe no aluno");
  const extended = await as("authenticated", ADMIN_ID, () => db.query(`update public.students set access_until = null where user_id = $1 returning user_id`, [EXPIRED_ID]));
  check(extended.rows.length === 1, "admin torna o acesso vitalício");
  check((await one("authenticated", EXPIRED_ID, `select public.student_me() as me`)).me.access === "active", "quem estava vencido volta a entrar");
  check(
    await rejects(() => as("authenticated", ADMIN_ID, () => db.query(`update public.students set granted_at = now() where user_id = $1`, [STUDENT_ID])), /permission denied/),
    "nem o admin muda a data de liberação pelo navegador",
  );

  console.log("\nmateriais em PDF");
  await db.exec(`insert into storage.objects (bucket_id, name) values ('course-materials', '${openLesson}/a.pdf')`);
  check((await as("authenticated", STUDENT_ID, () => db.query(`select name from storage.objects where bucket_id = 'course-materials'`))).rows.length === 1, "aluno ativo lê o PDF");
  check((await as("authenticated", BLOCKED_ID, () => db.query(`select name from storage.objects where bucket_id = 'course-materials'`))).rows.length === 0, "bloqueado não lê o PDF");
  check((await as("authenticated", STRANGER_ID, () => db.query(`select name from storage.objects where bucket_id = 'course-materials'`))).rows.length === 0, "logado comum não lê o PDF");

  console.log(failures ? `\n${failures} teste(s) falharam` : "\ntudo certo");
  process.exit(failures ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
