import type {
  CourseAnnouncement,
  CourseAnnouncementData,
  CourseLesson,
  CourseLessonData,
  CourseMaterial,
  CourseModule,
  CourseModuleData,
  CourseSample,
  CourseSettings,
  LessonProgress,
  Student,
  StudentCourse,
  StudentCredentials,
  StudentGrant,
  StudentLesson,
  StudentMe,
  StudentStatus,
  StudentUpdate,
} from "@/domain/course";

/** Área do aluno como o Jota administra no painel (aba Alunos). */
export interface CourseAdminRepository {
  getSettings(): Promise<CourseSettings>;
  saveSettings(data: CourseSettings): Promise<CourseSettings>;

  listModules(): Promise<CourseModule[]>;
  /** Módulo novo entra no fim da lista. */
  saveModule(id: string | null, data: CourseModuleData): Promise<CourseModule>;
  /** Apaga junto as aulas e os materiais do módulo. */
  removeModule(id: string): Promise<void>;
  /** Grava a ordem: o primeiro id vira a posição 0. */
  reorderModules(ids: readonly string[]): Promise<void>;

  listLessons(): Promise<CourseLesson[]>;
  saveLesson(id: string | null, data: CourseLessonData): Promise<CourseLesson>;
  removeLesson(id: string): Promise<void>;
  reorderLessons(ids: readonly string[]): Promise<void>;

  listMaterials(): Promise<CourseMaterial[]>;
  addLinkMaterial(lessonId: string, title: string, url: string): Promise<CourseMaterial>;
  /** Sobe o PDF e grava o material; se a gravação falhar, o arquivo sai do armazenamento. */
  addFileMaterial(lessonId: string, title: string, file: File): Promise<CourseMaterial>;
  removeMaterial(material: CourseMaterial): Promise<void>;
  /** Link para abrir o material (o arquivo ganha um link temporário). */
  materialUrl(material: CourseMaterial): Promise<string>;

  listAnnouncements(): Promise<CourseAnnouncement[]>;
  saveAnnouncement(id: string | null, data: CourseAnnouncementData): Promise<CourseAnnouncement>;
  removeAnnouncement(id: string): Promise<void>;

  listStudents(): Promise<Student[]>;
  listProgress(): Promise<LessonProgress[]>;
  /** Cria o login (ou aproveita o que já existe com o e-mail) e libera o acesso. */
  grantStudent(grant: StudentGrant): Promise<StudentCredentials>;
  /** Senha provisória nova, para reenviar o acesso. */
  resetStudentPassword(userId: string): Promise<string>;
  updateStudent(userId: string, update: StudentUpdate): Promise<void>;
  setStudentStatus(userId: string, status: StudentStatus): Promise<void>;
  /** Nulo = vitalício. */
  setStudentAccessUntil(userId: string, accessUntil: string | null): Promise<void>;
  /** Tira da lista de alunos (e o acesso). O login continua existindo para quem também é afiliado ou equipe. */
  removeStudent(userId: string): Promise<void>;
}

export type StudentAuthState = { status: "signed-out" } | { status: "signed-in"; email: string };

/** Área do aluno: login próprio, separado do painel da loja e do painel do afiliado. */
export interface StudentPortalService {
  /** Título e boas-vindas: aparecem também antes do login. */
  getSettings(): Promise<CourseSettings>;
  /** Aulas de amostra, abertas para visitantes. */
  samples(): Promise<CourseSample[]>;
  getAuthState(): Promise<StudentAuthState>;
  onAuthChange(listener: (state: StudentAuthState) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string, redirectTo: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  /** Nulo: o login existe, mas não é de aluno. */
  loadMe(): Promise<StudentMe | null>;
  course(): Promise<StudentCourse>;
  lesson(id: string): Promise<StudentLesson>;
  /** Devolve quando ficou concluída (nulo ao desmarcar). */
  markLesson(id: string, completed: boolean): Promise<string | null>;
}
