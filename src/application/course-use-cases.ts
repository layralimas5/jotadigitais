import { z } from "zod";
import {
  extendedAccessUntil,
  type CourseAnnouncement,
  type CourseLesson,
  type CourseMaterial,
  type CourseModule,
  type CourseSettings,
  type LessonProgress,
  type Student,
  type StudentCredentials,
  type StudentStatus,
} from "@/domain/course";
import type { AdminDeps } from "./admin-use-cases";
import type { StudentPortalService } from "./course-ports";
import { newPassword, optionalWhatsapp, parseOrThrow, personName, ValidationError } from "./schemas";

const text = (min: number, max: number, empty: string) =>
  z.string().trim().min(min, empty).max(max, `Use no máximo ${max} caracteres.`);

const longText = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres.`).default("");

const httpsLink = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "Link longo demais.")
    .refine((value) => /^https:\/\/[^\s]+$/.test(value), "Use o link completo, começando com https://.");

const optionalHttpsLink = (max: number) =>
  z
    .string()
    .trim()
    .nullable()
    .default(null)
    .transform((value) => value || null)
    .refine((value) => value === null || (value.length <= max && /^https:\/\/[^\s]+$/.test(value)), "Use o link completo, começando com https://.");

const optionalDays = z
  .number({ message: "Informe um número de dias." })
  .int("Use um número inteiro de dias.")
  .min(1, "Use pelo menos 1 dia.")
  .max(3650, "Use no máximo 3650 dias.")
  .nullable()
  .default(null);

export const courseSettingsSchema = z.object({
  title: text(2, 80, "Informe o nome da área do aluno."),
  welcomeTitle: text(2, 120, "Informe o título das boas-vindas."),
  welcomeMessage: longText(4000),
  defaultAccessDays: optionalDays,
});

export const courseModuleSchema = z.object({
  title: text(2, 120, "Informe o nome do módulo."),
  description: longText(1000),
  hidden: z.boolean().default(false),
});

export const courseLessonSchema = z.object({
  moduleId: z.string().min(1, "Escolha o módulo."),
  title: text(2, 120, "Informe o título da aula."),
  description: longText(5000),
  videoUrl: optionalHttpsLink(500),
  durationMinutes: z
    .number({ message: "Informe os minutos." })
    .int("Use minutos inteiros.")
    .min(1, "Use pelo menos 1 minuto.")
    .max(1440, "Use no máximo 1440 minutos.")
    .nullable()
    .default(null),
  hidden: z.boolean().default(false),
  isSample: z.boolean().default(false),
  releaseAt: z.iso.datetime({ offset: true, message: "Data inválida." }).nullable().default(null),
  releaseAfterDays: optionalDays,
});

const linkMaterialSchema = z.object({
  title: text(1, 120, "Informe o nome do material."),
  url: httpsLink(1000),
});

const MAX_MATERIAL_BYTES = 50 * 1024 * 1024;

export const courseAnnouncementSchema = z.object({
  title: text(2, 120, "Informe o título do recado."),
  body: text(1, 4000, "Escreva o recado."),
  pinned: z.boolean().default(false),
});

export const studentGrantSchema = z.object({
  name: personName,
  email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")),
  whatsapp: optionalWhatsapp.default(null),
  accessDays: optionalDays,
});

export const studentUpdateSchema = z.object({
  name: personName,
  whatsapp: optionalWhatsapp.default(null),
  note: longText(1000),
});

const extendDaysSchema = z
  .number({ message: "Informe quantos dias." })
  .int("Use um número inteiro de dias.")
  .min(1, "Use pelo menos 1 dia.")
  .max(3650, "Use no máximo 3650 dias.");

const studentSignInSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")),
  password: z.string().min(1, "Informe a senha."),
});

// ---------------------------------------------------------------------------
// Painel (aba Alunos)
// ---------------------------------------------------------------------------

export interface CourseAdminData {
  settings: CourseSettings;
  modules: CourseModule[];
  lessons: CourseLesson[];
  materials: CourseMaterial[];
  announcements: CourseAnnouncement[];
}

export async function loadCourseAdmin(deps: AdminDeps): Promise<CourseAdminData> {
  const [settings, modules, lessons, materials, announcements] = await Promise.all([
    deps.course.getSettings(),
    deps.course.listModules(),
    deps.course.listLessons(),
    deps.course.listMaterials(),
    deps.course.listAnnouncements(),
  ]);
  return { settings, modules, lessons, materials, announcements };
}

export interface StudentsAdminData {
  settings: CourseSettings;
  students: Student[];
  progress: LessonProgress[];
  modules: CourseModule[];
  lessons: CourseLesson[];
}

export async function loadStudentsAdmin(deps: AdminDeps): Promise<StudentsAdminData> {
  const [settings, students, progress, modules, lessons] = await Promise.all([
    deps.course.getSettings(),
    deps.course.listStudents(),
    deps.course.listProgress(),
    deps.course.listModules(),
    deps.course.listLessons(),
  ]);
  return { settings, students, progress, modules, lessons };
}

export function saveCourseSettings(deps: AdminDeps, raw: unknown): Promise<CourseSettings> {
  return deps.course.saveSettings(parseOrThrow(courseSettingsSchema, raw));
}

export function saveCourseModule(deps: AdminDeps, id: string | null, raw: unknown): Promise<CourseModule> {
  return deps.course.saveModule(id, parseOrThrow(courseModuleSchema, raw));
}

export const removeCourseModule = (deps: AdminDeps, id: string): Promise<void> => deps.course.removeModule(id);
export const reorderCourseModules = (deps: AdminDeps, ids: readonly string[]): Promise<void> => deps.course.reorderModules(ids);

export function saveCourseLesson(deps: AdminDeps, id: string | null, raw: unknown): Promise<CourseLesson> {
  return deps.course.saveLesson(id, parseOrThrow(courseLessonSchema, raw));
}

export const removeCourseLesson = (deps: AdminDeps, id: string): Promise<void> => deps.course.removeLesson(id);
export const reorderCourseLessons = (deps: AdminDeps, ids: readonly string[]): Promise<void> => deps.course.reorderLessons(ids);

export function addLinkMaterial(deps: AdminDeps, lessonId: string, raw: unknown): Promise<CourseMaterial> {
  const { title, url } = parseOrThrow(linkMaterialSchema, raw);
  return deps.course.addLinkMaterial(lessonId, title, url);
}

export function addFileMaterial(deps: AdminDeps, lessonId: string, title: string, file: File): Promise<CourseMaterial> {
  if (file.type !== "application/pdf") throw new ValidationError("Envie o material em PDF.", { file: "Envie o material em PDF." });
  if (file.size > MAX_MATERIAL_BYTES) throw new ValidationError("O PDF pode ter até 50 MB.", { file: "O PDF pode ter até 50 MB." });
  const name = title.trim() || file.name.replace(/\.pdf$/i, "");
  return deps.course.addFileMaterial(lessonId, name.slice(0, 120), file);
}

export const removeMaterial = (deps: AdminDeps, material: CourseMaterial): Promise<void> => deps.course.removeMaterial(material);
export const materialUrl = (deps: AdminDeps, material: CourseMaterial): Promise<string> => deps.course.materialUrl(material);

export function saveCourseAnnouncement(deps: AdminDeps, id: string | null, raw: unknown): Promise<CourseAnnouncement> {
  return deps.course.saveAnnouncement(id, parseOrThrow(courseAnnouncementSchema, raw));
}

export const removeCourseAnnouncement = (deps: AdminDeps, id: string): Promise<void> => deps.course.removeAnnouncement(id);

export function grantStudent(deps: AdminDeps, raw: unknown): Promise<StudentCredentials> {
  return deps.course.grantStudent(parseOrThrow(studentGrantSchema, raw));
}

export const resetStudentPassword = (deps: AdminDeps, userId: string): Promise<string> => deps.course.resetStudentPassword(userId);

export function updateStudent(deps: AdminDeps, userId: string, raw: unknown): Promise<void> {
  return deps.course.updateStudent(userId, parseOrThrow(studentUpdateSchema, raw));
}

export const setStudentStatus = (deps: AdminDeps, userId: string, status: StudentStatus): Promise<void> => deps.course.setStudentStatus(userId, status);

/** Soma dias ao prazo (a partir de hoje se já venceu). */
export function extendStudentAccess(deps: AdminDeps, student: Pick<Student, "userId" | "accessUntil">, days: unknown): Promise<void> {
  const value = parseOrThrow(extendDaysSchema, days);
  return deps.course.setStudentAccessUntil(student.userId, extendedAccessUntil(student.accessUntil, value));
}

export const makeStudentAccessLifetime = (deps: AdminDeps, userId: string): Promise<void> => deps.course.setStudentAccessUntil(userId, null);

export const removeStudent = (deps: AdminDeps, userId: string): Promise<void> => deps.course.removeStudent(userId);

// ---------------------------------------------------------------------------
// Área do aluno
// ---------------------------------------------------------------------------

export function studentSignIn(portal: StudentPortalService, raw: unknown): Promise<void> {
  const { email, password } = parseOrThrow(studentSignInSchema, raw);
  return portal.signIn(email, password);
}

export function studentRequestPasswordReset(portal: StudentPortalService, rawEmail: unknown, redirectTo: string): Promise<void> {
  const email = parseOrThrow(z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")), rawEmail);
  return portal.requestPasswordReset(email, redirectTo);
}

export function studentUpdatePassword(portal: StudentPortalService, raw: unknown): Promise<void> {
  const { password } = parseOrThrow(
    z.object({ password: newPassword, confirm: z.string() }).refine((value) => value.password === value.confirm, {
      path: ["confirm"],
      message: "As senhas não são iguais.",
    }),
    raw,
  );
  return portal.updatePassword(password);
}
