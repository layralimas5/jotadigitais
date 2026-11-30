import { FunctionsHttpError, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { CourseAdminRepository, StudentAuthState, StudentPortalService } from "@/application/course-ports";
import {
  DEFAULT_COURSE_SETTINGS,
  type CourseAnnouncement,
  type CourseAnnouncementData,
  type CourseLesson,
  type CourseLessonData,
  type CourseMaterial,
  type CourseModule,
  type CourseModuleData,
  type CourseSample,
  type CourseSettings,
  type LessonProgress,
  type Student,
  type StudentCourse,
  type StudentCredentials,
  type StudentGrant,
  type StudentLesson,
  type StudentMaterial,
  type StudentMe,
  type StudentStatus,
  type StudentUpdate,
} from "@/domain/course";
import { InvalidCredentialsError } from "@/domain/errors";
import { fail } from "./supabase-repositories";

export const STUDENTS_FUNCTION = "students";
const MATERIALS_BUCKET = "course-materials";
/** Link do PDF vale 1 hora: dá para ler com calma, e quem copiar o link não abre depois. */
const SIGNED_URL_SECONDS = 3600;

// ---------------------------------------------------------------------------
// Linhas do banco
// ---------------------------------------------------------------------------

const settingsRowSchema = z.object({
  title: z.string(),
  welcome_title: z.string(),
  welcome_message: z.string(),
  default_access_days: z.number().nullable(),
});

const toSettings = (raw: unknown): CourseSettings => {
  const row = settingsRowSchema.parse(raw);
  return { title: row.title, welcomeTitle: row.welcome_title, welcomeMessage: row.welcome_message, defaultAccessDays: row.default_access_days };
};

const MODULE_COLUMNS = "id, title, description, position, hidden, created_at";
const moduleRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  position: z.number(),
  hidden: z.boolean(),
  created_at: z.string(),
});

const toModule = (raw: unknown): CourseModule => {
  const row = moduleRowSchema.parse(raw);
  return { id: row.id, title: row.title, description: row.description, position: row.position, hidden: row.hidden, createdAt: row.created_at };
};

const LESSON_COLUMNS =
  "id, module_id, title, description, video_url, duration_minutes, position, hidden, is_sample, release_at, release_after_days, created_at";
const lessonRowSchema = z.object({
  id: z.string(),
  module_id: z.string(),
  title: z.string(),
  description: z.string(),
  video_url: z.string().nullable(),
  duration_minutes: z.number().nullable(),
  position: z.number(),
  hidden: z.boolean(),
  is_sample: z.boolean(),
  release_at: z.string().nullable(),
  release_after_days: z.number().nullable(),
  created_at: z.string(),
});

const toLesson = (raw: unknown): CourseLesson => {
  const row = lessonRowSchema.parse(raw);
  return {
    id: row.id,
    moduleId: row.module_id,
    title: row.title,
    description: row.description,
    videoUrl: row.video_url,
    durationMinutes: row.duration_minutes,
    position: row.position,
    hidden: row.hidden,
    isSample: row.is_sample,
    releaseAt: row.release_at,
    releaseAfterDays: row.release_after_days,
    createdAt: row.created_at,
  };
};

const lessonRowOf = (data: CourseLessonData) => ({
  module_id: data.moduleId,
  title: data.title,
  description: data.description,
  video_url: data.videoUrl,
  duration_minutes: data.durationMinutes,
  hidden: data.hidden,
  is_sample: data.isSample,
  release_at: data.releaseAt,
  release_after_days: data.releaseAfterDays,
  updated_at: new Date().toISOString(),
});

const MATERIAL_COLUMNS = "id, lesson_id, kind, title, url, path, position";
const materialRowSchema = z.object({
  id: z.string(),
  lesson_id: z.string(),
  kind: z.enum(["file", "link"]),
  title: z.string(),
  url: z.string().nullable(),
  path: z.string().nullable(),
  position: z.number(),
});

const toMaterial = (raw: unknown): CourseMaterial => {
  const row = materialRowSchema.parse(raw);
  return { id: row.id, lessonId: row.lesson_id, kind: row.kind, title: row.title, url: row.url, path: row.path, position: row.position };
};

const ANNOUNCEMENT_COLUMNS = "id, title, body, pinned, created_at";
const announcementRowSchema = z.object({ id: z.string(), title: z.string(), body: z.string(), pinned: z.boolean(), created_at: z.string() });

const toAnnouncement = (raw: unknown): CourseAnnouncement => {
  const row = announcementRowSchema.parse(raw);
  return { id: row.id, title: row.title, body: row.body, pinned: row.pinned, createdAt: row.created_at };
};

const STUDENT_COLUMNS = "user_id, name, email, whatsapp, status, access_until, granted_at, source, note, last_seen_at";
const studentRowSchema = z.object({
  user_id: z.string(),
  name: z.string(),
  email: z.string(),
  whatsapp: z.string().nullable(),
  status: z.enum(["active", "blocked"]),
  access_until: z.string().nullable(),
  granted_at: z.string(),
  source: z.enum(["manual", "order"]),
  note: z.string(),
  last_seen_at: z.string().nullable(),
});

const toStudent = (raw: unknown): Student => {
  const row = studentRowSchema.parse(raw);
  return {
    userId: row.user_id,
    name: row.name,
    email: row.email,
    whatsapp: row.whatsapp,
    status: row.status,
    accessUntil: row.access_until,
    grantedAt: row.granted_at,
    source: row.source,
    note: row.note,
    lastSeenAt: row.last_seen_at,
  };
};

const progressRowSchema = z.object({ user_id: z.string(), lesson_id: z.string(), completed_at: z.string().nullable(), last_viewed_at: z.string() });

const toProgress = (raw: unknown): LessonProgress => {
  const row = progressRowSchema.parse(raw);
  return { userId: row.user_id, lessonId: row.lesson_id, completedAt: row.completed_at, lastViewedAt: row.last_viewed_at };
};

// ---------------------------------------------------------------------------
// Edge Function `students` (cria o login com a chave de serviço)
// ---------------------------------------------------------------------------

const credentialsSchema = z.object({ userId: z.string(), email: z.string(), password: z.string().nullable() });
const passwordResponseSchema = z.object({ password: z.string() });
const functionErrorSchema = z.object({ error: z.string() });

async function failFromStudentsFunction(error: unknown): Promise<never> {
  console.error(error);
  if (error instanceof FunctionsHttpError) {
    const body: unknown = await error.context.json().catch(() => null);
    const parsed = functionErrorSchema.safeParse(body);
    const code = parsed.success ? parsed.data.error : "";
    if (code === "forbidden") throw new Error("Só quem tem acesso ao sistema pode liberar alunos.");
    if (code === "staff") throw new Error("Esse e-mail é de alguém da equipe da loja. Use outro e-mail para a área do aluno.");
    if (code === "not_found") throw new Error("Esse aluno não existe mais. Atualize a lista.");
    if (code === "invalid") throw new Error("Dados inválidos. Confira nome, e-mail e WhatsApp.");
  }
  throw new Error("Não foi possível falar com o servidor. Tente de novo em instantes.");
}

/** Caminho do PDF no bucket: pasta da aula + nome único (o nome original fica só no título). */
const materialPathOf = (lessonId: string) => `${lessonId}/${crypto.randomUUID()}.pdf`;

async function nextPosition(client: SupabaseClient, table: "course_modules" | "course_lessons" | "course_materials", filter?: [string, string]): Promise<number> {
  let query = client.from(table).select("position").order("position", { ascending: false }).limit(1);
  if (filter) query = query.eq(filter[0], filter[1]);
  const { data, error } = await query;
  if (error) fail(error);
  const last = z.array(z.object({ position: z.number() })).parse(data)[0];
  return last ? last.position + 1 : 0;
}

/** Grava a ordem um por um (são poucas linhas; a ordem nova vale quando todos terminam). */
async function writeOrder(client: SupabaseClient, table: "course_modules" | "course_lessons", ids: readonly string[]): Promise<void> {
  const results = await Promise.all(ids.map((id, position) => client.from(table).update({ position }).eq("id", id)));
  const failed = results.find((result) => result.error);
  if (failed?.error) fail(failed.error);
}

export class SupabaseCourseAdminRepository implements CourseAdminRepository {
  constructor(private readonly client: SupabaseClient) {}

  async getSettings(): Promise<CourseSettings> {
    const { data, error } = await this.client.from("course_settings").select("title, welcome_title, welcome_message, default_access_days").eq("id", 1).maybeSingle();
    if (error) fail(error);
    return data ? toSettings(data) : DEFAULT_COURSE_SETTINGS;
  }

  async saveSettings(settings: CourseSettings): Promise<CourseSettings> {
    const { data, error } = await this.client
      .from("course_settings")
      .update({
        title: settings.title,
        welcome_title: settings.welcomeTitle,
        welcome_message: settings.welcomeMessage,
        default_access_days: settings.defaultAccessDays,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1)
      .select("title, welcome_title, welcome_message, default_access_days")
      .single();
    if (error) fail(error);
    return toSettings(data);
  }

  async listModules(): Promise<CourseModule[]> {
    const { data, error } = await this.client.from("course_modules").select(MODULE_COLUMNS).order("position").order("created_at");
    if (error) fail(error);
    return data.map(toModule);
  }

  async saveModule(id: string | null, data: CourseModuleData): Promise<CourseModule> {
    const row = { title: data.title, description: data.description, hidden: data.hidden };
    const request = id
      ? this.client.from("course_modules").update(row).eq("id", id)
      : this.client.from("course_modules").insert({ ...row, position: await nextPosition(this.client, "course_modules") });
    const { data: saved, error } = await request.select(MODULE_COLUMNS).single();
    if (error) fail(error);
    return toModule(saved);
  }

  async removeModule(id: string): Promise<void> {
    const paths = await this.filePathsWhere("module", id);
    const { error } = await this.client.from("course_modules").delete().eq("id", id);
    if (error) fail(error);
    await this.removeFiles(paths);
  }

  reorderModules(ids: readonly string[]): Promise<void> {
    return writeOrder(this.client, "course_modules", ids);
  }

  async listLessons(): Promise<CourseLesson[]> {
    const { data, error } = await this.client.from("course_lessons").select(LESSON_COLUMNS).order("position").order("created_at");
    if (error) fail(error);
    return data.map(toLesson);
  }

  async saveLesson(id: string | null, data: CourseLessonData): Promise<CourseLesson> {
    const row = lessonRowOf(data);
    const request = id
      ? this.client.from("course_lessons").update(row).eq("id", id)
      : this.client.from("course_lessons").insert({ ...row, position: await nextPosition(this.client, "course_lessons", ["module_id", data.moduleId]) });
    const { data: saved, error } = await request.select(LESSON_COLUMNS).single();
    if (error) fail(error);
    return toLesson(saved);
  }

  async removeLesson(id: string): Promise<void> {
    const paths = await this.filePathsWhere("lesson", id);
    const { error } = await this.client.from("course_lessons").delete().eq("id", id);
    if (error) fail(error);
    await this.removeFiles(paths);
  }

  reorderLessons(ids: readonly string[]): Promise<void> {
    return writeOrder(this.client, "course_lessons", ids);
  }

  async listMaterials(): Promise<CourseMaterial[]> {
    const { data, error } = await this.client.from("course_materials").select(MATERIAL_COLUMNS).order("position").order("created_at");
    if (error) fail(error);
    return data.map(toMaterial);
  }

  async addLinkMaterial(lessonId: string, title: string, url: string): Promise<CourseMaterial> {
    const position = await nextPosition(this.client, "course_materials", ["lesson_id", lessonId]);
    const { data, error } = await this.client.from("course_materials").insert({ lesson_id: lessonId, kind: "link", title, url, position }).select(MATERIAL_COLUMNS).single();
    if (error) fail(error);
    return toMaterial(data);
  }

  async addFileMaterial(lessonId: string, title: string, file: File): Promise<CourseMaterial> {
    const path = materialPathOf(lessonId);
    const upload = await this.client.storage.from(MATERIALS_BUCKET).upload(path, file, { contentType: "application/pdf", upsert: false });
    if (upload.error) {
      console.error(upload.error);
      throw new Error("Não foi possível enviar o PDF. Confira a internet e tente de novo.");
    }
    const position = await nextPosition(this.client, "course_materials", ["lesson_id", lessonId]);
    const { data, error } = await this.client.from("course_materials").insert({ lesson_id: lessonId, kind: "file", title, path, position }).select(MATERIAL_COLUMNS).single();
    if (error) {
      await this.removeFiles([path]);
      fail(error);
    }
    return toMaterial(data);
  }

  async removeMaterial(material: CourseMaterial): Promise<void> {
    const { error } = await this.client.from("course_materials").delete().eq("id", material.id);
    if (error) fail(error);
    if (material.path) await this.removeFiles([material.path]);
  }

  async materialUrl(material: CourseMaterial): Promise<string> {
    if (material.url) return material.url;
    if (!material.path) throw new Error("Material sem arquivo.");
    return signedUrl(this.client, material.path);
  }

  async listAnnouncements(): Promise<CourseAnnouncement[]> {
    const { data, error } = await this.client.from("course_announcements").select(ANNOUNCEMENT_COLUMNS).order("pinned", { ascending: false }).order("created_at", { ascending: false });
    if (error) fail(error);
    return data.map(toAnnouncement);
  }

  async saveAnnouncement(id: string | null, data: CourseAnnouncementData): Promise<CourseAnnouncement> {
    const request = id ? this.client.from("course_announcements").update(data).eq("id", id) : this.client.from("course_announcements").insert(data);
    const { data: saved, error } = await request.select(ANNOUNCEMENT_COLUMNS).single();
    if (error) fail(error);
    return toAnnouncement(saved);
  }

  async removeAnnouncement(id: string): Promise<void> {
    const { error } = await this.client.from("course_announcements").delete().eq("id", id);
    if (error) fail(error);
  }

  async listStudents(): Promise<Student[]> {
    const { data, error } = await this.client.from("students").select(STUDENT_COLUMNS).order("granted_at", { ascending: false });
    if (error) fail(error);
    return data.map(toStudent);
  }

  async listProgress(): Promise<LessonProgress[]> {
    const { data, error } = await this.client.from("lesson_progress").select("user_id, lesson_id, completed_at, last_viewed_at");
    if (error) fail(error);
    return data.map(toProgress);
  }

  async grantStudent(grant: StudentGrant): Promise<StudentCredentials> {
    const { data, error } = await this.client.functions.invoke(STUDENTS_FUNCTION, { body: { action: "grant", ...grant } });
    if (error) return failFromStudentsFunction(error);
    return credentialsSchema.parse(data);
  }

  async resetStudentPassword(userId: string): Promise<string> {
    const { data, error } = await this.client.functions.invoke(STUDENTS_FUNCTION, { body: { action: "reset_password", userId } });
    if (error) return failFromStudentsFunction(error);
    return passwordResponseSchema.parse(data).password;
  }

  async updateStudent(userId: string, update: StudentUpdate): Promise<void> {
    await this.updateStudentRow(userId, { name: update.name, whatsapp: update.whatsapp, note: update.note });
  }

  async setStudentStatus(userId: string, status: StudentStatus): Promise<void> {
    await this.updateStudentRow(userId, { status });
  }

  async setStudentAccessUntil(userId: string, accessUntil: string | null): Promise<void> {
    await this.updateStudentRow(userId, { access_until: accessUntil });
  }

  async removeStudent(userId: string): Promise<void> {
    const { error } = await this.client.from("students").delete().eq("user_id", userId);
    if (error) fail(error);
  }

  private async updateStudentRow(userId: string, row: Record<string, unknown>): Promise<void> {
    const { data, error } = await this.client.from("students").update(row).eq("user_id", userId).select("user_id").maybeSingle();
    if (error) fail(error);
    if (!data) throw new Error("Esse aluno não existe mais. Atualize a lista.");
  }

  /** PDFs de um módulo ou de uma aula, para apagar do armazenamento junto. */
  private async filePathsWhere(scope: "module" | "lesson", id: string): Promise<string[]> {
    const lessonIds =
      scope === "lesson"
        ? [id]
        : z
            .array(z.object({ id: z.string() }))
            .parse((await this.client.from("course_lessons").select("id").eq("module_id", id)).data ?? [])
            .map((row) => row.id);
    if (!lessonIds.length) return [];
    const { data, error } = await this.client.from("course_materials").select("path").in("lesson_id", lessonIds).eq("kind", "file");
    if (error) fail(error);
    return z
      .array(z.object({ path: z.string().nullable() }))
      .parse(data)
      .flatMap((row) => (row.path ? [row.path] : []));
  }

  /** Arquivo que sobrar no armazenamento não quebra nada: só registra para limpar depois. */
  private async removeFiles(paths: readonly string[]): Promise<void> {
    if (!paths.length) return;
    const { error } = await this.client.storage.from(MATERIALS_BUCKET).remove([...paths]);
    if (error) console.error("PDF do curso não saiu do armazenamento", error);
  }
}

async function signedUrl(client: SupabaseClient, path: string): Promise<string> {
  const { data, error } = await client.storage.from(MATERIALS_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error) {
    console.error(error);
    throw new Error("Não foi possível abrir o material agora. Tente de novo.");
  }
  return data.signedUrl;
}

// ---------------------------------------------------------------------------
// Área do aluno
// ---------------------------------------------------------------------------

const meSchema = z.object({
  name: z.string(),
  email: z.string(),
  whatsapp: z.string().nullable(),
  accessUntil: z.string().nullable(),
  grantedAt: z.string(),
  access: z.enum(["active", "blocked", "expired"]),
});

const courseSchema = z.object({
  modules: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string(),
      lessons: z.array(
        z.object({
          id: z.string(),
          title: z.string(),
          description: z.string(),
          durationMinutes: z.number().nullable(),
          releaseAt: z.string().nullable(),
          createdAt: z.string(),
          completedAt: z.string().nullable(),
          lastViewedAt: z.string().nullable(),
          materialCount: z.number(),
        }),
      ),
    }),
  ),
  announcements: z.array(z.object({ id: z.string(), title: z.string(), body: z.string(), pinned: z.boolean(), createdAt: z.string() })),
});

const lessonSchema = z.discriminatedUnion("locked", [
  z.object({ id: z.string(), locked: z.literal(true), releaseAt: z.string() }),
  z.object({
    id: z.string(),
    locked: z.literal(false),
    moduleId: z.string(),
    title: z.string(),
    description: z.string(),
    videoUrl: z.string().nullable(),
    durationMinutes: z.number().nullable(),
    completedAt: z.string().nullable(),
    materials: z.array(z.object({ id: z.string(), kind: z.enum(["file", "link"]), title: z.string(), url: z.string().nullable(), path: z.string().nullable() })),
  }),
]);

const sampleSchema = z.array(
  z.object({
    id: z.string(),
    moduleTitle: z.string(),
    title: z.string(),
    description: z.string(),
    videoUrl: z.string().nullable(),
    durationMinutes: z.number().nullable(),
  }),
);

const authStateOf = (session: Session | null): StudentAuthState =>
  session?.user.email ? { status: "signed-in", email: session.user.email } : { status: "signed-out" };

/**
 * Usa um cliente Supabase só dele (outra chave no navegador): entrar como aluno não derruba o login do painel
 * nem o do afiliado no mesmo aparelho.
 */
export class SupabaseStudentPortalService implements StudentPortalService {
  constructor(private readonly client: SupabaseClient) {}

  async getSettings(): Promise<CourseSettings> {
    const { data, error } = await this.client.from("course_settings").select("title, welcome_title, welcome_message, default_access_days").eq("id", 1).maybeSingle();
    if (error) fail(error);
    return data ? toSettings(data) : DEFAULT_COURSE_SETTINGS;
  }

  async samples(): Promise<CourseSample[]> {
    const { data, error } = await this.client.rpc("course_samples");
    if (error) fail(error);
    return sampleSchema.parse(data);
  }

  async getAuthState(): Promise<StudentAuthState> {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    return authStateOf(data.session);
  }

  onAuthChange(listener: (state: StudentAuthState) => void): () => void {
    // Só entrar e sair: a renovação do token a cada hora não precisa recarregar a área do aluno.
    const { data } = this.client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") listener(authStateOf(session));
    });
    return () => data.subscription.unsubscribe();
  }

  async signIn(email: string, password: string): Promise<void> {
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    if (!error) return;
    if (error.status === 400) throw new InvalidCredentialsError();
    console.error(error);
    throw new Error("Não foi possível entrar agora. Tente de novo em instantes.");
  }

  async signOut(): Promise<void> {
    const { error } = await this.client.auth.signOut();
    if (error) throw error;
  }

  async requestPasswordReset(email: string, redirectTo: string): Promise<void> {
    const { error } = await this.client.auth.resetPasswordForEmail(email, { redirectTo });
    if (!error) return;
    console.error(error);
    throw new Error("Não foi possível enviar o link agora. Tente de novo em alguns minutos.");
  }

  async updatePassword(password: string): Promise<void> {
    const { error } = await this.client.auth.updateUser({ password });
    if (!error) return;
    console.error(error);
    if (error.code === "same_password") throw new Error("A nova senha precisa ser diferente da atual.");
    throw new Error("Não foi possível trocar a senha. Entre de novo e tente outra vez.");
  }

  async loadMe(): Promise<StudentMe | null> {
    const { data, error } = await this.client.rpc("student_me");
    if (error) fail(error);
    return data === null ? null : meSchema.parse(data);
  }

  async course(): Promise<StudentCourse> {
    const { data, error } = await this.client.rpc("student_course");
    if (error) fail(error);
    return courseSchema.parse(data);
  }

  async lesson(id: string): Promise<StudentLesson> {
    const { data, error } = await this.client.rpc("student_lesson", { p_lesson_id: id });
    if (error) {
      if (error.message.includes("lesson_not_found")) throw new Error("Essa aula não existe mais.");
      fail(error);
    }
    const lesson = lessonSchema.parse(data);
    if (lesson.locked) return lesson;
    const materials: StudentMaterial[] = await Promise.all(
      lesson.materials.map(async (material) => ({
        id: material.id,
        kind: material.kind,
        title: material.title,
        url: material.url ?? (material.path ? await signedUrl(this.client, material.path) : ""),
      })),
    );
    return { ...lesson, materials: materials.filter((material) => material.url) };
  }

  async markLesson(id: string, completed: boolean): Promise<string | null> {
    const { data, error } = await this.client.rpc("student_mark_lesson", { p_lesson_id: id, p_completed: completed });
    if (error) {
      if (error.message.includes("lesson_locked")) throw new Error("Essa aula ainda não foi liberada.");
      fail(error);
    }
    return z.string().nullable().parse(data);
  }
}
