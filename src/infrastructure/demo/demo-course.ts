import type { CourseAdminRepository, StudentAuthState, StudentPortalService } from "@/application/course-ports";
import {
  DEFAULT_COURSE_SETTINGS,
  studentAccessOf,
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
  type StudentMe,
  type StudentStatus,
  type StudentUpdate,
} from "@/domain/course";
import { InvalidCredentialsError } from "@/domain/errors";
import { newId, simulateLatency, type DemoDatabase, type DemoState } from "./demo-database";

/** Aluno do modo demonstração: a senha fica aqui porque não há servidor de login. */
interface DemoStudent extends Student {
  password: string;
}

export interface DemoCourseState {
  settings: CourseSettings;
  modules: CourseModule[];
  lessons: CourseLesson[];
  materials: CourseMaterial[];
  announcements: CourseAnnouncement[];
  students: DemoStudent[];
  progress: LessonProgress[];
  /** E-mail de quem está logado na área do aluno deste navegador. */
  sessionEmail: string | null;
}

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();

export const DEMO_STUDENT_EMAIL = "aluno@exemplo.com";
export const DEMO_STUDENT_PASSWORD = "aluno12345";

function seedCourse(): DemoCourseState {
  const modules: CourseModule[] = [
    { id: "mod-1", title: "Comece por aqui", description: "Como a sua conta chega e o que fazer nas primeiras horas.", position: 0, hidden: false, createdAt: daysAgo(30) },
    { id: "mod-2", title: "Crescendo a conta", description: "Postagem, constância e o que o algoritmo valoriza.", position: 1, hidden: false, createdAt: daysAgo(30) },
  ];
  const lesson = (id: string, moduleId: string, position: number, title: string, extra: Partial<CourseLesson> = {}): CourseLesson => ({
    id,
    moduleId,
    title,
    description: "",
    videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    durationMinutes: 8,
    position,
    hidden: false,
    isSample: false,
    releaseAt: null,
    releaseAfterDays: null,
    createdAt: daysAgo(30),
    ...extra,
  });
  return {
    settings: DEFAULT_COURSE_SETTINGS,
    modules,
    lessons: [
      lesson("les-1", "mod-1", 0, "Boas-vindas e como funciona", { isSample: true, description: "Um passeio rápido pela área do aluno." }),
      lesson("les-2", "mod-1", 1, "Trocando nome, foto e @ com segurança", { description: "O passo a passo para deixar a conta com a sua cara sem perder alcance." }),
      lesson("les-3", "mod-2", 0, "Rotina de postagem que funciona", { createdAt: daysAgo(2) }),
      lesson("les-4", "mod-2", 1, "Como ler os números da conta", { releaseAfterDays: 7 }),
    ],
    materials: [{ id: "mat-1", lessonId: "les-2", kind: "link", title: "Checklist da troca de perfil", url: "https://jotadigitais.com.br", path: null, position: 0 }],
    announcements: [{ id: "ann-1", title: "Aula nova no ar", body: "Saiu a aula \"Rotina de postagem que funciona\" no módulo Crescendo a conta.", pinned: true, createdAt: daysAgo(2) }],
    students: [
      {
        userId: "stu-1",
        name: "Bruna Alves",
        email: DEMO_STUDENT_EMAIL,
        whatsapp: "11987654321",
        status: "active",
        accessUntil: null,
        grantedAt: daysAgo(3),
        source: "manual",
        note: "",
        lastSeenAt: daysAgo(1),
        password: DEMO_STUDENT_PASSWORD,
      },
    ],
    progress: [{ userId: "stu-1", lessonId: "les-1", completedAt: daysAgo(2), lastViewedAt: daysAgo(2) }],
    sessionEmail: null,
  };
}

/** A parte do curso no banco de exemplo; quem usava a demonstração antes dela ganha o curso de exemplo. */
function courseOf(state: DemoState): DemoCourseState {
  state.courseArea ??= seedCourse();
  return state.courseArea;
}

const publicStudent = ({ password: _password, ...student }: DemoStudent): Student => student;

function temporaryPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return `${Array.from(crypto.getRandomValues(new Uint32Array(10)), (value) => chars[value % chars.length]).join("")}7a`;
}

const releaseAtFor = (lesson: CourseLesson, grantedAt: string): string | null => {
  const dates = [lesson.releaseAt, lesson.releaseAfterDays ? new Date(new Date(grantedAt).getTime() + lesson.releaseAfterDays * DAY_MS).toISOString() : null].filter(
    (value): value is string => value !== null,
  );
  return dates.length ? dates.sort().at(-1)! : null;
};

export class DemoCourseAdminRepository implements CourseAdminRepository {
  /** PDFs só desta aba: arquivo não cabe no localStorage. */
  private readonly files = new Map<string, string>();

  constructor(private readonly db: DemoDatabase) {}

  private read(): DemoCourseState {
    return structuredClone(courseOf(this.db.read()));
  }

  private change<T>(mutate: (course: DemoCourseState) => T): T {
    return this.db.write((state) => mutate(courseOf(state)));
  }

  async getSettings(): Promise<CourseSettings> {
    return this.read().settings;
  }

  async saveSettings(data: CourseSettings): Promise<CourseSettings> {
    await simulateLatency();
    return this.change((course) => (course.settings = data));
  }

  async listModules(): Promise<CourseModule[]> {
    return this.read().modules.sort((a, b) => a.position - b.position);
  }

  async saveModule(id: string | null, data: CourseModuleData): Promise<CourseModule> {
    await simulateLatency();
    return this.change((course) => {
      if (id) {
        const current = course.modules.find((module) => module.id === id);
        if (!current) throw new Error("Esse módulo não existe mais.");
        Object.assign(current, data);
        return current;
      }
      const created: CourseModule = { ...data, id: newId("mod"), position: course.modules.length, createdAt: new Date().toISOString() };
      course.modules.push(created);
      return created;
    });
  }

  async removeModule(id: string): Promise<void> {
    await simulateLatency();
    this.change((course) => {
      const lessonIds = new Set(course.lessons.filter((lesson) => lesson.moduleId === id).map((lesson) => lesson.id));
      course.modules = course.modules.filter((module) => module.id !== id);
      course.lessons = course.lessons.filter((lesson) => !lessonIds.has(lesson.id));
      course.materials = course.materials.filter((material) => !lessonIds.has(material.lessonId));
      course.progress = course.progress.filter((item) => !lessonIds.has(item.lessonId));
    });
  }

  async reorderModules(ids: readonly string[]): Promise<void> {
    this.change((course) => {
      for (const module of course.modules) module.position = ids.indexOf(module.id);
    });
  }

  async listLessons(): Promise<CourseLesson[]> {
    return this.read().lessons.sort((a, b) => a.position - b.position);
  }

  async saveLesson(id: string | null, data: CourseLessonData): Promise<CourseLesson> {
    await simulateLatency();
    return this.change((course) => {
      if (id) {
        const current = course.lessons.find((lesson) => lesson.id === id);
        if (!current) throw new Error("Essa aula não existe mais.");
        Object.assign(current, data);
        return current;
      }
      const position = course.lessons.filter((lesson) => lesson.moduleId === data.moduleId).length;
      const created: CourseLesson = { ...data, id: newId("les"), position, createdAt: new Date().toISOString() };
      course.lessons.push(created);
      return created;
    });
  }

  async removeLesson(id: string): Promise<void> {
    await simulateLatency();
    this.change((course) => {
      course.lessons = course.lessons.filter((lesson) => lesson.id !== id);
      course.materials = course.materials.filter((material) => material.lessonId !== id);
      course.progress = course.progress.filter((item) => item.lessonId !== id);
    });
  }

  async reorderLessons(ids: readonly string[]): Promise<void> {
    this.change((course) => {
      for (const lesson of course.lessons) if (ids.includes(lesson.id)) lesson.position = ids.indexOf(lesson.id);
    });
  }

  async listMaterials(): Promise<CourseMaterial[]> {
    return this.read().materials.sort((a, b) => a.position - b.position);
  }

  async addLinkMaterial(lessonId: string, title: string, url: string): Promise<CourseMaterial> {
    await simulateLatency();
    return this.change((course) => {
      const created: CourseMaterial = { id: newId("mat"), lessonId, kind: "link", title, url, path: null, position: course.materials.length };
      course.materials.push(created);
      return created;
    });
  }

  async addFileMaterial(lessonId: string, title: string, file: File): Promise<CourseMaterial> {
    await simulateLatency();
    const path = `${lessonId}/${newId("pdf")}.pdf`;
    this.files.set(path, URL.createObjectURL(file));
    return this.change((course) => {
      const created: CourseMaterial = { id: newId("mat"), lessonId, kind: "file", title, url: null, path, position: course.materials.length };
      course.materials.push(created);
      return created;
    });
  }

  async removeMaterial(material: CourseMaterial): Promise<void> {
    this.change((course) => {
      course.materials = course.materials.filter((item) => item.id !== material.id);
    });
  }

  async materialUrl(material: CourseMaterial): Promise<string> {
    if (material.url) return material.url;
    const url = material.path ? this.files.get(material.path) : undefined;
    if (!url) throw new Error("No modo demonstração o PDF fica só na aba em que foi enviado.");
    return url;
  }

  async listAnnouncements(): Promise<CourseAnnouncement[]> {
    return this.read().announcements.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  }

  async saveAnnouncement(id: string | null, data: CourseAnnouncementData): Promise<CourseAnnouncement> {
    await simulateLatency();
    return this.change((course) => {
      if (id) {
        const current = course.announcements.find((item) => item.id === id);
        if (!current) throw new Error("Esse recado não existe mais.");
        Object.assign(current, data);
        return current;
      }
      const created: CourseAnnouncement = { ...data, id: newId("ann"), createdAt: new Date().toISOString() };
      course.announcements.push(created);
      return created;
    });
  }

  async removeAnnouncement(id: string): Promise<void> {
    this.change((course) => {
      course.announcements = course.announcements.filter((item) => item.id !== id);
    });
  }

  async listStudents(): Promise<Student[]> {
    return this.read()
      .students.map(publicStudent)
      .sort((a, b) => b.grantedAt.localeCompare(a.grantedAt));
  }

  async listProgress(): Promise<LessonProgress[]> {
    return this.read().progress;
  }

  async grantStudent(grant: StudentGrant): Promise<StudentCredentials> {
    await simulateLatency();
    const accessUntil = grant.accessDays === null ? null : new Date(Date.now() + grant.accessDays * DAY_MS).toISOString();
    return this.change((course) => {
      const existing = course.students.find((student) => student.email === grant.email);
      if (existing) {
        Object.assign(existing, { name: grant.name, whatsapp: grant.whatsapp, status: "active", accessUntil });
        return { userId: existing.userId, email: existing.email, password: null };
      }
      const password = temporaryPassword();
      const created: DemoStudent = {
        userId: newId("stu"),
        name: grant.name,
        email: grant.email,
        whatsapp: grant.whatsapp,
        status: "active",
        accessUntil,
        grantedAt: new Date().toISOString(),
        source: "manual",
        note: "",
        lastSeenAt: null,
        password,
      };
      course.students.push(created);
      return { userId: created.userId, email: created.email, password };
    });
  }

  async resetStudentPassword(userId: string): Promise<string> {
    await simulateLatency();
    return this.changeStudent(userId, (student) => (student.password = temporaryPassword()));
  }

  async updateStudent(userId: string, update: StudentUpdate): Promise<void> {
    await simulateLatency();
    this.changeStudent(userId, (student) => Object.assign(student, update));
  }

  async setStudentStatus(userId: string, status: StudentStatus): Promise<void> {
    await simulateLatency();
    this.changeStudent(userId, (student) => (student.status = status));
  }

  async setStudentAccessUntil(userId: string, accessUntil: string | null): Promise<void> {
    await simulateLatency();
    this.changeStudent(userId, (student) => (student.accessUntil = accessUntil));
  }

  async removeStudent(userId: string): Promise<void> {
    await simulateLatency();
    this.change((course) => {
      course.students = course.students.filter((student) => student.userId !== userId);
      course.progress = course.progress.filter((item) => item.userId !== userId);
    });
  }

  private changeStudent<T>(userId: string, mutate: (student: DemoStudent) => T): T {
    return this.change((course) => {
      const student = course.students.find((item) => item.userId === userId);
      if (!student) throw new Error("Esse aluno não existe mais. Atualize a lista.");
      return mutate(student);
    });
  }
}

/** Login de demonstração: aluno@exemplo.com / aluno12345 (ou quem o Jota liberar na aba Alunos). */
export class DemoStudentPortalService implements StudentPortalService {
  private readonly listeners = new Set<(state: StudentAuthState) => void>();

  constructor(private readonly db: DemoDatabase) {}

  private state(): DemoCourseState {
    return courseOf(this.db.read());
  }

  private signedIn(): DemoStudent | null {
    const course = this.state();
    return course.students.find((student) => student.email === course.sessionEmail) ?? null;
  }

  private activeStudent(): DemoStudent {
    const student = this.signedIn();
    if (!student || studentAccessOf(student) !== "active") throw new Error("Seu acesso não está ativo.");
    return student;
  }

  private notify(state: StudentAuthState) {
    for (const listener of this.listeners) listener(state);
  }

  async getSettings(): Promise<CourseSettings> {
    return this.state().settings;
  }

  async samples(): Promise<CourseSample[]> {
    const course = this.state();
    const visibleModules = new Map(course.modules.filter((module) => !module.hidden).map((module) => [module.id, module]));
    return course.lessons
      .filter((lesson) => lesson.isSample && !lesson.hidden && visibleModules.has(lesson.moduleId))
      .map((lesson) => ({
        id: lesson.id,
        moduleTitle: visibleModules.get(lesson.moduleId)?.title ?? "",
        title: lesson.title,
        description: lesson.description,
        videoUrl: lesson.videoUrl,
        durationMinutes: lesson.durationMinutes,
      }));
  }

  async getAuthState(): Promise<StudentAuthState> {
    const email = this.state().sessionEmail;
    return email ? { status: "signed-in", email } : { status: "signed-out" };
  }

  onAuthChange(listener: (state: StudentAuthState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async signIn(email: string, password: string): Promise<void> {
    await simulateLatency();
    const student = this.state().students.find((item) => item.email === email && item.password === password);
    if (!student) throw new InvalidCredentialsError();
    this.db.write((state) => (courseOf(state).sessionEmail = email));
    this.notify({ status: "signed-in", email });
  }

  async signOut(): Promise<void> {
    this.db.write((state) => (courseOf(state).sessionEmail = null));
    this.notify({ status: "signed-out" });
  }

  async requestPasswordReset(): Promise<void> {
    await simulateLatency();
  }

  async updatePassword(password: string): Promise<void> {
    await simulateLatency();
    const email = this.state().sessionEmail;
    this.db.write((state) => {
      const student = courseOf(state).students.find((item) => item.email === email);
      if (!student) throw new Error("Entre de novo para trocar a senha.");
      student.password = password;
    });
  }

  async loadMe(): Promise<StudentMe | null> {
    const student = this.signedIn();
    if (!student) return null;
    return {
      name: student.name,
      email: student.email,
      whatsapp: student.whatsapp,
      accessUntil: student.accessUntil,
      grantedAt: student.grantedAt,
      access: studentAccessOf(student),
    };
  }

  course(): Promise<StudentCourse> {
    return this.courseView();
  }

  async lesson(id: string): Promise<StudentLesson> {
    await simulateLatency();
    const student = this.activeStudent();
    const course = this.state();
    const lesson = course.lessons.find((item) => item.id === id && !item.hidden && !course.modules.find((module) => module.id === item.moduleId)?.hidden);
    if (!lesson) throw new Error("Essa aula não existe mais.");
    const releaseAt = releaseAtFor(lesson, student.grantedAt);
    if (releaseAt && releaseAt > new Date().toISOString()) return { id, locked: true, releaseAt };
    const now = new Date().toISOString();
    const progress = this.db.write((state) => {
      const current = courseOf(state);
      let item = current.progress.find((entry) => entry.userId === student.userId && entry.lessonId === id);
      if (!item) {
        item = { userId: student.userId, lessonId: id, completedAt: null, lastViewedAt: now };
        current.progress.push(item);
      }
      item.lastViewedAt = now;
      const me = current.students.find((entry) => entry.userId === student.userId);
      if (me) me.lastSeenAt = now;
      return { ...item };
    });
    return {
      id,
      locked: false,
      moduleId: lesson.moduleId,
      title: lesson.title,
      description: lesson.description,
      videoUrl: lesson.videoUrl,
      durationMinutes: lesson.durationMinutes,
      completedAt: progress.completedAt,
      materials: course.materials
        .filter((material) => material.lessonId === id && material.url)
        .map((material) => ({ id: material.id, kind: material.kind, title: material.title, url: material.url ?? "" })),
    };
  }

  async markLesson(id: string, completed: boolean): Promise<string | null> {
    await simulateLatency();
    const student = this.activeStudent();
    const completedAt = completed ? new Date().toISOString() : null;
    this.db.write((state) => {
      const current = courseOf(state);
      const item = current.progress.find((entry) => entry.userId === student.userId && entry.lessonId === id);
      if (item) item.completedAt = completedAt;
      else current.progress.push({ userId: student.userId, lessonId: id, completedAt, lastViewedAt: new Date().toISOString() });
    });
    return completedAt;
  }

  private async courseView(): Promise<StudentCourse> {
    await simulateLatency();
    const student = this.activeStudent();
    const course = this.db.write((state) => {
      const current = courseOf(state);
      const me = current.students.find((entry) => entry.userId === student.userId);
      if (me) me.lastSeenAt = new Date().toISOString();
      return structuredClone(current);
    });
    const progressOf = (lessonId: string) => course.progress.find((item) => item.userId === student.userId && item.lessonId === lessonId);
    return {
      modules: course.modules
        .filter((module) => !module.hidden)
        .sort((a, b) => a.position - b.position)
        .map((module) => ({
          id: module.id,
          title: module.title,
          description: module.description,
          lessons: course.lessons
            .filter((lesson) => lesson.moduleId === module.id && !lesson.hidden)
            .sort((a, b) => a.position - b.position)
            .map((lesson) => ({
              id: lesson.id,
              title: lesson.title,
              description: lesson.description,
              durationMinutes: lesson.durationMinutes,
              releaseAt: releaseAtFor(lesson, student.grantedAt),
              createdAt: lesson.createdAt,
              completedAt: progressOf(lesson.id)?.completedAt ?? null,
              lastViewedAt: progressOf(lesson.id)?.lastViewedAt ?? null,
              materialCount: course.materials.filter((material) => material.lessonId === lesson.id).length,
            })),
        })),
      announcements: [...course.announcements].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)),
    };
  }
}
