import { STUDENT_ACCESS_LABEL, studentAccessOf, studentPercentOf, type LessonProgress, type Student } from "@/domain/course";
import { downloadCsv } from "@/ui/lib/csv";
import { formatDate, localIsoDate } from "../lib/dates";

/** Planilha dos alunos (Excel em português): uma linha por aluno, com situação, prazo e progresso. */
export function exportStudentsCsv(students: readonly Student[], progress: readonly LessonProgress[], visibleLessonIds: ReadonlySet<string>): void {
  const header = ["Nome", "E-mail", "WhatsApp", "Situação", "Liberado em", "Prazo", "Último acesso", "Progresso (%)"];
  const rows = students.map((student) => [
    student.name,
    student.email,
    student.whatsapp,
    STUDENT_ACCESS_LABEL[studentAccessOf(student)],
    formatDate(student.grantedAt),
    student.accessUntil ? formatDate(student.accessUntil) : "Vitalício",
    student.lastSeenAt ? formatDate(student.lastSeenAt) : "Nunca entrou",
    studentPercentOf(student.userId, progress, visibleLessonIds),
  ]);
  downloadCsv(`alunos-${localIsoDate()}.csv`, [header, ...rows]);
}
