// Área do aluno: o curso (módulos, aulas, materiais, mural), os alunos e o progresso.

export interface CourseSettings {
  title: string;
  welcomeTitle: string;
  welcomeMessage: string;
  /** Dias de acesso de quem é liberado sem prazo escolhido. Nulo = vitalício. */
  defaultAccessDays: number | null;
}

export const DEFAULT_COURSE_SETTINGS: CourseSettings = {
  title: "Área do aluno",
  welcomeTitle: "Boas-vindas!",
  welcomeMessage: "Aqui ficam todas as aulas. Comece pelo primeiro módulo e marque cada aula como assistida para acompanhar o seu progresso.",
  defaultAccessDays: null,
};

export interface CourseModuleData {
  title: string;
  description: string;
  hidden: boolean;
}

export interface CourseModule extends CourseModuleData {
  id: string;
  position: number;
  createdAt: string;
}

export interface CourseLessonData {
  moduleId: string;
  title: string;
  description: string;
  videoUrl: string | null;
  durationMinutes: number | null;
  hidden: boolean;
  /** Aberta para quem ainda não é aluno. */
  isSample: boolean;
  /** Libera nesta data (ISO). */
  releaseAt: string | null;
  /** Libera N dias depois da liberação do aluno. */
  releaseAfterDays: number | null;
}

export interface CourseLesson extends CourseLessonData {
  id: string;
  position: number;
  createdAt: string;
}

export type CourseMaterialKind = "file" | "link";

export interface CourseMaterial {
  id: string;
  lessonId: string;
  kind: CourseMaterialKind;
  title: string;
  /** Link: o endereço. Arquivo: nulo (o arquivo mora em `path`). */
  url: string | null;
  path: string | null;
  position: number;
}

export interface CourseAnnouncementData {
  title: string;
  body: string;
  pinned: boolean;
}

export interface CourseAnnouncement extends CourseAnnouncementData {
  id: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Alunos
// ---------------------------------------------------------------------------

export type StudentStatus = "active" | "blocked";
export type StudentSource = "manual" | "order";
/** Situação do acesso agora: ativo, bloqueado pelo Jota ou com o prazo vencido. */
export type StudentAccess = "active" | "blocked" | "expired";

export interface Student {
  userId: string;
  name: string;
  email: string;
  whatsapp: string | null;
  status: StudentStatus;
  /** Nulo = vitalício. */
  accessUntil: string | null;
  grantedAt: string;
  source: StudentSource;
  note: string;
  lastSeenAt: string | null;
}

export interface StudentUpdate {
  name: string;
  whatsapp: string | null;
  note: string;
}

export interface LessonProgress {
  userId: string;
  lessonId: string;
  completedAt: string | null;
  lastViewedAt: string;
}

/** Liberar um aluno novo (ou de novo): o sistema cria o login. */
export interface StudentGrant {
  name: string;
  email: string;
  whatsapp: string | null;
  /** Dias de acesso a partir de agora. Nulo = vitalício. */
  accessDays: number | null;
}

/** Resposta da liberação: a senha provisória só vem quando o login foi criado agora (ou trocado). */
export interface StudentCredentials {
  userId: string;
  email: string;
  /** Nula quando a pessoa já tinha login no sistema: entra com a senha que já usa. */
  password: string | null;
}

export function studentAccessOf(student: Pick<Student, "status" | "accessUntil">, now: Date = new Date()): StudentAccess {
  if (student.status === "blocked") return "blocked";
  if (student.accessUntil && new Date(student.accessUntil).getTime() <= now.getTime()) return "expired";
  return "active";
}

export const STUDENT_ACCESS_LABEL: Record<StudentAccess, string> = {
  active: "Ativo",
  blocked: "Bloqueado",
  expired: "Vencido",
};

/** Prazo novo somando dias: a partir do prazo atual se ainda vale, senão a partir de agora. */
export function extendedAccessUntil(current: string | null, days: number, now: Date = new Date()): string {
  const base = current && new Date(current).getTime() > now.getTime() ? new Date(current) : now;
  return new Date(base.getTime() + days * 86_400_000).toISOString();
}

export const accessUntilFromDays = (days: number | null, now: Date = new Date()): string | null =>
  days === null ? null : new Date(now.getTime() + days * 86_400_000).toISOString();

// ---------------------------------------------------------------------------
// O curso do jeito que o aluno vê
// ---------------------------------------------------------------------------

export interface StudentLessonSummary {
  id: string;
  title: string;
  description: string;
  durationMinutes: number | null;
  /** Quando libera para este aluno; nula ou no passado = já liberada. */
  releaseAt: string | null;
  createdAt: string;
  completedAt: string | null;
  lastViewedAt: string | null;
  materialCount: number;
}

export interface StudentModule {
  id: string;
  title: string;
  description: string;
  lessons: StudentLessonSummary[];
}

export interface StudentCourse {
  modules: StudentModule[];
  announcements: CourseAnnouncement[];
}

export interface StudentMaterial {
  id: string;
  kind: CourseMaterialKind;
  title: string;
  /** Link pronto para abrir (o arquivo já vem com o link assinado). */
  url: string;
}

export type StudentLesson =
  | { id: string; locked: true; releaseAt: string }
  | {
      id: string;
      locked: false;
      moduleId: string;
      title: string;
      description: string;
      videoUrl: string | null;
      durationMinutes: number | null;
      completedAt: string | null;
      materials: StudentMaterial[];
    };

export interface StudentMe {
  name: string;
  email: string;
  whatsapp: string | null;
  accessUntil: string | null;
  grantedAt: string;
  access: StudentAccess;
}

export interface CourseSample {
  id: string;
  moduleTitle: string;
  title: string;
  description: string;
  videoUrl: string | null;
  durationMinutes: number | null;
}

/** Aula nova: liberou (ou foi publicada) nos últimos 7 dias. */
const NEW_LESSON_DAYS = 7;

export const isLessonReleased = (lesson: Pick<StudentLessonSummary, "releaseAt">, now: Date = new Date()): boolean =>
  !lesson.releaseAt || new Date(lesson.releaseAt).getTime() <= now.getTime();

export function isLessonNew(lesson: Pick<StudentLessonSummary, "releaseAt" | "createdAt" | "completedAt">, now: Date = new Date()): boolean {
  if (lesson.completedAt || !isLessonReleased(lesson, now)) return false;
  const since = new Date(lesson.releaseAt ?? lesson.createdAt).getTime();
  return now.getTime() - since <= NEW_LESSON_DAYS * 86_400_000;
}

export interface ModuleProgress {
  done: number;
  total: number;
  /** 0 a 100. */
  percent: number;
}

export function progressOf(lessons: readonly Pick<StudentLessonSummary, "completedAt">[]): ModuleProgress {
  const total = lessons.length;
  const done = lessons.filter((lesson) => lesson.completedAt).length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

export const courseProgressOf = (course: StudentCourse): ModuleProgress => progressOf(course.modules.flatMap((module) => module.lessons));

/** "Continuar de onde parou": a última aula aberta e não concluída; sem ela, a primeira liberada e não concluída. */
export function continueLessonOf(course: StudentCourse, now: Date = new Date()): StudentLessonSummary | null {
  const lessons = course.modules.flatMap((module) => module.lessons).filter((lesson) => isLessonReleased(lesson, now));
  const lastOpen = lessons
    .filter((lesson) => lesson.lastViewedAt && !lesson.completedAt)
    .sort((a, b) => (b.lastViewedAt ?? "").localeCompare(a.lastViewedAt ?? ""))[0];
  return lastOpen ?? lessons.find((lesson) => !lesson.completedAt) ?? null;
}

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Busca por título e descrição, sem diferenciar acento nem maiúscula. */
export function searchLessons(course: StudentCourse, query: string): { module: StudentModule; lesson: StudentLessonSummary }[] {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return course.modules.flatMap((module) =>
    module.lessons
      .filter((lesson) => {
        const haystack = normalize(`${lesson.title} ${lesson.description} ${module.title}`);
        return terms.every((term) => haystack.includes(term));
      })
      .map((lesson) => ({ module, lesson })),
  );
}

/** Aula anterior e próxima na ordem do curso (para os botões da tela da aula). */
export function neighborLessonsOf(course: StudentCourse, lessonId: string): { previous: StudentLessonSummary | null; next: StudentLessonSummary | null } {
  const lessons = course.modules.flatMap((module) => module.lessons);
  const index = lessons.findIndex((lesson) => lesson.id === lessonId);
  if (index < 0) return { previous: null, next: null };
  return { previous: lessons[index - 1] ?? null, next: lessons[index + 1] ?? null };
}

// ---------------------------------------------------------------------------
// Montar o curso do aluno a partir das tabelas (modo demonstração e "Ver como aluno").
// Mesmas regras das funções student_* do banco: quem muda uma, muda a outra.
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;
/** O mural do aluno mostra os 30 recados mais importantes (fixados primeiro, depois os mais novos). */
const MAX_STUDENT_ANNOUNCEMENTS = 30;

const timeOf = (iso: string): number => new Date(iso).getTime();

const byPosition = (a: { position: number; createdAt: string }, b: { position: number; createdAt: string }): number =>
  a.position - b.position || timeOf(a.createdAt) - timeOf(b.createdAt);

/** Tabelas do curso que montam a visão do aluno. */
export interface StudentCourseSource {
  modules: readonly CourseModule[];
  lessons: readonly CourseLesson[];
  materials: readonly CourseMaterial[];
  announcements: readonly CourseAnnouncement[];
  progress: readonly LessonProgress[];
}

/**
 * Igual a `lesson_release_at`: numa data e/ou N dias depois da liberação do aluno (as duas juntas, vale a mais tarde).
 * Nula = sem regra, já liberada.
 */
export function lessonReleaseAt(lesson: Pick<CourseLessonData, "releaseAt" | "releaseAfterDays">, grantedAt: string): string | null {
  const times: number[] = [];
  if (lesson.releaseAt) times.push(timeOf(lesson.releaseAt));
  if (lesson.releaseAfterDays) times.push(timeOf(grantedAt) + lesson.releaseAfterDays * DAY_MS);
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
}

export const sortCourseAnnouncements = (announcements: readonly CourseAnnouncement[]): CourseAnnouncement[] =>
  [...announcements].sort((a, b) => Number(b.pinned) - Number(a.pinned) || timeOf(b.createdAt) - timeOf(a.createdAt));

/** Módulos visíveis em ordem, cada um com as aulas visíveis em ordem. */
function visibleCourseOf(source: Pick<StudentCourseSource, "modules" | "lessons">): { module: CourseModule; lessons: CourseLesson[] }[] {
  return source.modules
    .filter((module) => !module.hidden)
    .sort(byPosition)
    .map((module) => ({ module, lessons: source.lessons.filter((lesson) => lesson.moduleId === module.id && !lesson.hidden).sort(byPosition) }));
}

/** Ficha do aluno como ele vê (igual a `student_me`). */
export const studentMeOf = (student: Student, now: Date = new Date()): StudentMe => ({
  name: student.name,
  email: student.email,
  whatsapp: student.whatsapp,
  accessUntil: student.accessUntil,
  grantedAt: student.grantedAt,
  access: studentAccessOf(student, now),
});

/** Curso do jeito que este aluno vê (igual a `student_course`, sem registrar o último acesso). */
export function studentCourseOf(source: StudentCourseSource, student: Pick<Student, "userId" | "grantedAt">): StudentCourse {
  const progressByLesson = new Map(source.progress.filter((item) => item.userId === student.userId).map((item) => [item.lessonId, item]));
  return {
    modules: visibleCourseOf(source).map(({ module, lessons }) => ({
      id: module.id,
      title: module.title,
      description: module.description,
      lessons: lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        description: lesson.description,
        durationMinutes: lesson.durationMinutes,
        releaseAt: lessonReleaseAt(lesson, student.grantedAt),
        createdAt: lesson.createdAt,
        completedAt: progressByLesson.get(lesson.id)?.completedAt ?? null,
        lastViewedAt: progressByLesson.get(lesson.id)?.lastViewedAt ?? null,
        materialCount: source.materials.filter((material) => material.lessonId === lesson.id).length,
      })),
    })),
    announcements: sortCourseAnnouncements(source.announcements).slice(0, MAX_STUDENT_ANNOUNCEMENTS),
  };
}

/** Aula aberta com os materiais ainda crus (cada adaptador resolve o link do arquivo). */
export type StudentLessonDraft =
  | Extract<StudentLesson, { locked: true }>
  | (Omit<Extract<StudentLesson, { locked: false }>, "materials"> & { materials: CourseMaterial[] });

/**
 * Uma aula como este aluno vê (igual a `student_lesson`, sem registrar "parou aqui").
 * Nula: a aula não existe para o aluno (apagada, escondida ou de módulo escondido).
 */
export function studentLessonOf(
  source: StudentCourseSource,
  student: Pick<Student, "userId" | "grantedAt">,
  lessonId: string,
  now: Date = new Date(),
): StudentLessonDraft | null {
  const lesson = visibleCourseOf(source)
    .flatMap((entry) => entry.lessons)
    .find((item) => item.id === lessonId);
  if (!lesson) return null;
  const releaseAt = lessonReleaseAt(lesson, student.grantedAt);
  if (releaseAt && timeOf(releaseAt) > now.getTime()) return { id: lesson.id, locked: true, releaseAt };
  const progress = source.progress.find((item) => item.userId === student.userId && item.lessonId === lesson.id);
  return {
    id: lesson.id,
    locked: false,
    moduleId: lesson.moduleId,
    title: lesson.title,
    description: lesson.description,
    videoUrl: lesson.videoUrl,
    durationMinutes: lesson.durationMinutes,
    completedAt: progress?.completedAt ?? null,
    materials: source.materials.filter((material) => material.lessonId === lesson.id).sort((a, b) => a.position - b.position),
  };
}

/** Aulas de amostra (igual a `course_samples`): marcadas como amostra, visíveis e de módulo visível. */
export function courseSamplesOf(source: Pick<StudentCourseSource, "modules" | "lessons">): CourseSample[] {
  return visibleCourseOf(source).flatMap(({ module, lessons }) =>
    lessons
      .filter((lesson) => lesson.isSample)
      .map((lesson) => ({
        id: lesson.id,
        moduleTitle: module.title,
        title: lesson.title,
        description: lesson.description,
        videoUrl: lesson.videoUrl,
        durationMinutes: lesson.durationMinutes,
      })),
  );
}

// ---------------------------------------------------------------------------
// Vídeo: link do Jota vira o endereço do player embutido
// ---------------------------------------------------------------------------

export type VideoEmbed = { kind: "iframe"; src: string } | { kind: "file"; src: string } | { kind: "link"; src: string };

/** YouTube, Vimeo, Google Drive e Panda viram player; arquivo .mp4/.webm toca direto; o resto abre em outra aba. */
export function videoEmbedOf(url: string): VideoEmbed {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { kind: "link", src: url };
  }
  const host = parsed.hostname.replace(/^www\./, "").replace(/^m\./, "");
  if (host === "youtu.be") return youtube(parsed.pathname.slice(1));
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const id = parsed.searchParams.get("v") ?? parsed.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1];
    if (id) return youtube(id);
  }
  if (host === "vimeo.com") {
    const [id, hash] = parsed.pathname.split("/").filter(Boolean);
    if (id && /^\d+$/.test(id)) return { kind: "iframe", src: `https://player.vimeo.com/video/${id}${hash ? `?h=${hash}` : ""}` };
  }
  if (host === "player.vimeo.com") return { kind: "iframe", src: url };
  if (host === "drive.google.com") {
    const id = parsed.pathname.match(/\/file\/d\/([^/]+)/)?.[1] ?? parsed.searchParams.get("id");
    if (id) return { kind: "iframe", src: `https://drive.google.com/file/d/${id}/preview` };
  }
  if (host.endsWith("pandavideo.com.br") && parsed.pathname.includes("embed")) return { kind: "iframe", src: url };
  if (/\.(mp4|webm|m4v)$/i.test(parsed.pathname)) return { kind: "file", src: url };
  return { kind: "link", src: url };
}

/** Link que vira player na página (não só um link para abrir fora). */
export const isPlayableVideoUrl = (url: string) => url.startsWith("https://") && videoEmbedOf(url).kind !== "link";

function youtube(id: string): VideoEmbed {
  const clean = id.replace(/[^\w-]/g, "");
  return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${clean}?rel=0&modestbranding=1` };
}

// ---------------------------------------------------------------------------
// Números do painel
// ---------------------------------------------------------------------------

export interface StudentStats {
  total: number;
  active: number;
  /** Entraram nos últimos 7 dias. */
  activeThisWeek: number;
  /** Concluíram todas as aulas visíveis. */
  completed: number;
  /** Média de aulas concluídas, de 0 a 100. */
  averagePercent: number;
}

export function studentStatsOf(
  students: readonly Student[],
  progress: readonly LessonProgress[],
  visibleLessonIds: ReadonlySet<string>,
  now: Date = new Date(),
): StudentStats {
  const total = visibleLessonIds.size;
  const doneBy = new Map<string, number>();
  for (const item of progress) {
    if (item.completedAt && visibleLessonIds.has(item.lessonId)) doneBy.set(item.userId, (doneBy.get(item.userId) ?? 0) + 1);
  }
  const percents = students.map((student) => (total ? Math.min(100, Math.round(((doneBy.get(student.userId) ?? 0) / total) * 100)) : 0));
  const weekAgo = now.getTime() - 7 * 86_400_000;
  return {
    total: students.length,
    active: students.filter((student) => studentAccessOf(student, now) === "active").length,
    activeThisWeek: students.filter((student) => student.lastSeenAt && new Date(student.lastSeenAt).getTime() >= weekAgo).length,
    completed: percents.filter((percent) => total > 0 && percent === 100).length,
    averagePercent: percents.length ? Math.round(percents.reduce((sum, value) => sum + value, 0) / percents.length) : 0,
  };
}

/** Percentual de cada aluno (aulas visíveis concluídas). */
export function studentPercentOf(userId: string, progress: readonly LessonProgress[], visibleLessonIds: ReadonlySet<string>): number {
  const total = visibleLessonIds.size;
  if (!total) return 0;
  const done = progress.filter((item) => item.userId === userId && item.completedAt && visibleLessonIds.has(item.lessonId)).length;
  return Math.min(100, Math.round((done / total) * 100));
}

/** Aulas que o aluno vê no curso: nem a aula nem o módulo escondidos. */
export function visibleLessonIdsOf(modules: readonly CourseModule[], lessons: readonly CourseLesson[]): Set<string> {
  const visibleModules = new Set(modules.filter((module) => !module.hidden).map((module) => module.id));
  return new Set(lessons.filter((lesson) => !lesson.hidden && visibleModules.has(lesson.moduleId)).map((lesson) => lesson.id));
}

/** Mensagem do WhatsApp com o acesso (o Jota manda pelo botão; a senha só aparece quando foi criada agora). */
export function studentAccessMessage(input: { name: string; email: string; password: string | null; loginUrl: string; courseTitle: string }): string {
  const firstName = input.name.trim().split(/\s+/)[0] ?? input.name;
  const lines = [
    `Oi, ${firstName}! Seu acesso à ${input.courseTitle} da Jota Digitais está liberado.`,
    "",
    `Entre em: ${input.loginUrl}`,
    `E-mail: ${input.email}`,
    input.password ? `Senha provisória: ${input.password}` : "Senha: a mesma que você já usa no site.",
  ];
  if (input.password) lines.push("", "Depois de entrar, troque a senha em Perfil.");
  return lines.join("\n");
}
