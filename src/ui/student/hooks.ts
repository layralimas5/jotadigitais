import { useCallback, useEffect, useState } from "react";
import { DEFAULT_COURSE_SETTINGS, type CourseSettings } from "@/domain/course";
import { useAsync } from "@/ui/hooks/useAsync";
import { useStudentPortal } from "./session";

/** Título e boas-vindas da área do aluno. Enquanto carrega (ou se falhar), valem os textos padrão. */
export function useCourseSettings(): CourseSettings {
  const portal = useStudentPortal();
  const state = useAsync(() => portal.getSettings(), "student-settings");
  return state.status === "success" ? state.data : DEFAULT_COURSE_SETTINGS;
}

/** Curso do jeito que o aluno vê (módulos, aulas, progresso e mural). */
export function useStudentCourse() {
  const portal = useStudentPortal();
  return useAsync(() => portal.course(), "student-course", { keepPrevious: true });
}

export function useStudentLesson(id: string) {
  const portal = useStudentPortal();
  return useAsync(() => portal.lesson(id), `student-lesson:${id}`);
}

export function useCourseSamples() {
  const portal = useStudentPortal();
  return useAsync(() => portal.samples(), "student-samples");
}

const messageOf = (reason: unknown, fallback: string) => (reason instanceof Error ? reason.message : fallback);

/** Ação com estado de envio e erro. Devolve falso quando falha (o erro fica no estado). */
export function useStudentAction<A extends unknown[]>(action: (...args: A) => Promise<unknown>, fallback = "Algo deu errado. Tente de novo.") {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async (...args: A): Promise<boolean> => {
      setPending(true);
      setError(null);
      try {
        await action(...args);
        return true;
      } catch (reason) {
        console.error(reason);
        setError(messageOf(reason, fallback));
        return false;
      } finally {
        setPending(false);
      }
    },
    [action, fallback],
  );
  return { run, pending, error, clearError: () => setError(null) };
}

const STUDENT_HEAD_TAGS: ReadonlyArray<{ tag: "link" | "meta"; attributes: Record<string, string> }> = [
  { tag: "link", attributes: { rel: "manifest", href: "/aluno.webmanifest" } },
  { tag: "meta", attributes: { name: "mobile-web-app-capable", content: "yes" } },
  { tag: "meta", attributes: { name: "apple-mobile-web-app-capable", content: "yes" } },
  { tag: "meta", attributes: { name: "apple-mobile-web-app-title", content: "Área do aluno" } },
  { tag: "meta", attributes: { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" } },
];

/** Área do aluno como app: o manifesto só vale dentro de /aluno (a loja não vira app). Sai ao fechar a área. */
export function useStudentAppHead() {
  useEffect(() => {
    const elements = STUDENT_HEAD_TAGS.map(({ tag, attributes }) => {
      const element = document.createElement(tag);
      Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
      document.head.appendChild(element);
      return element;
    });
    return () => elements.forEach((element) => element.remove());
  }, []);
}
