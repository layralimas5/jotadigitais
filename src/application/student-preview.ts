import {
  courseSamplesOf,
  studentAccessOf,
  studentCourseOf,
  studentLessonOf,
  studentMeOf,
  type CourseMaterial,
  type CourseSample,
  type CourseSettings,
  type Student,
  type StudentCourse,
  type StudentCourseSource,
  type StudentLesson,
  type StudentMaterial,
  type StudentMe,
} from "@/domain/course";
import { PreviewReadOnlyError } from "@/domain/errors";
import { maskEmail, maskPhone } from "@/domain/privacy-mask";
import type { CourseAdminRepository, StudentAuthState, StudentPortalService } from "./course-ports";

/**
 * Área do aluno vista pela desenvolvedora ("Ver como aluno"): o mesmo curso, a mesma liberação de aulas e o mesmo
 * progresso que esse aluno vê, lidos pelo acesso do painel. E-mail e WhatsApp mascarados, e nada é gravado em nome
 * dele (nem "parou aqui", nem último acesso). As regras vêm do domínio, iguais às funções student_* do banco.
 */
export class PreviewStudentPortalService implements StudentPortalService {
  constructor(
    private readonly admin: CourseAdminRepository,
    private readonly userId: string,
  ) {}

  private readOnly(): Promise<never> {
    return Promise.reject(new PreviewReadOnlyError());
  }

  private async student(): Promise<Student | null> {
    return (await this.admin.listStudents()).find((student) => student.userId === this.userId) ?? null;
  }

  /** Como o banco: o curso só abre para aluno com acesso valendo. */
  private async activeStudent(): Promise<Student> {
    const student = await this.student();
    if (!student) throw new Error("Esse aluno não existe mais.");
    if (studentAccessOf(student) !== "active") throw new Error("O acesso deste aluno não está ativo.");
    return student;
  }

  private async source(): Promise<StudentCourseSource> {
    const [modules, lessons, materials, announcements, progress] = await Promise.all([
      this.admin.listModules(),
      this.admin.listLessons(),
      this.admin.listMaterials(),
      this.admin.listAnnouncements(),
      this.admin.listProgress(),
    ]);
    return { modules, lessons, materials, announcements, progress: progress.filter((item) => item.userId === this.userId) };
  }

  /** Material que não abre (PDF fora do armazenamento) some da lista, como na área do aluno. */
  private async materialOf(material: CourseMaterial): Promise<StudentMaterial[]> {
    try {
      return [{ id: material.id, kind: material.kind, title: material.title, url: await this.admin.materialUrl(material) }];
    } catch (error) {
      console.warn("Material sem link na visualização", error);
      return [];
    }
  }

  getSettings(): Promise<CourseSettings> {
    return this.admin.getSettings();
  }

  async samples(): Promise<CourseSample[]> {
    const [modules, lessons] = await Promise.all([this.admin.listModules(), this.admin.listLessons()]);
    return courseSamplesOf({ modules, lessons });
  }

  async getAuthState(): Promise<StudentAuthState> {
    const student = await this.student();
    return student ? { status: "signed-in", email: maskEmail(student.email) ?? student.email } : { status: "signed-out" };
  }

  onAuthChange(): () => void {
    return () => undefined;
  }

  signIn(): Promise<void> {
    return this.readOnly();
  }

  signOut(): Promise<void> {
    return this.readOnly();
  }

  requestPasswordReset(): Promise<void> {
    return this.readOnly();
  }

  updatePassword(): Promise<void> {
    return this.readOnly();
  }

  async loadMe(): Promise<StudentMe | null> {
    const student = await this.student();
    if (!student) return null;
    const me = studentMeOf(student);
    return { ...me, email: maskEmail(me.email) ?? me.email, whatsapp: maskPhone(me.whatsapp) };
  }

  async course(): Promise<StudentCourse> {
    const [student, source] = await Promise.all([this.activeStudent(), this.source()]);
    return studentCourseOf(source, student);
  }

  async lesson(id: string): Promise<StudentLesson> {
    const [student, source] = await Promise.all([this.activeStudent(), this.source()]);
    const lesson = studentLessonOf(source, student, id);
    if (!lesson) throw new Error("Essa aula não existe mais.");
    if (lesson.locked) return lesson;
    const materials = (await Promise.all(lesson.materials.map((material) => this.materialOf(material)))).flat();
    return { ...lesson, materials };
  }

  markLesson(): Promise<string | null> {
    return this.readOnly();
  }
}
