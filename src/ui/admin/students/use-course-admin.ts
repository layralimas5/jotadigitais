import { loadCourseAdmin, loadStudentsAdmin } from "@/application/course-use-cases";
import { useAdminView } from "../admin-view";
import { useAdminQuery } from "../hooks";

/** Curso inteiro do painel (configurações, módulos, aulas, materiais e mural). */
export const useCourseAdmin = () => useAdminQuery(loadCourseAdmin, "course-admin");

/** Alunos, progresso e o que é preciso para calcular o percentual de cada um. */
export const useStudentsAdmin = () => useAdminQuery(loadStudentsAdmin, "students-admin");

/** No "Ver como" a área do aluno é só leitura. */
export const useReadOnly = (): boolean => useAdminView().previewing;
