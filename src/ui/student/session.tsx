import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { container } from "@/app/container";
import type { StudentPortalService } from "@/application/course-ports";
import type { StudentMe } from "@/domain/course";

export const STUDENT_BASE_PATH = "/aluno";
export const STUDENT_LOGIN_PATH = "/aluno/entrar";

export type StudentSessionState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "error"; message: string }
  /** `me` nulo: o login existe, mas não é de aluno (ex.: alguém da equipe ou um afiliado). */
  | { status: "signed-in"; email: string; me: StudentMe | null };

interface StudentSessionValue {
  state: StudentSessionState;
  portal: StudentPortalService;
  /** Busca de novo a ficha (depois de entrar ou trocar a senha). */
  refresh: () => void;
  signOut: () => Promise<void>;
}

const StudentSessionContext = createContext<StudentSessionValue | null>(null);

async function loadState(portal: StudentPortalService): Promise<StudentSessionState> {
  const auth = await portal.getAuthState();
  if (auth.status === "signed-out") return auth;
  return { status: "signed-in", email: auth.email, me: await portal.loadMe() };
}

export function StudentSessionProvider({ children, portal = container.students }: { children: ReactNode; portal?: StudentPortalService }) {
  const [state, setState] = useState<StudentSessionState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadState(portal).then(
      (next) => !cancelled && setState(next),
      (error: unknown) => {
        console.error(error);
        if (!cancelled) setState({ status: "error", message: "Não deu para abrir a área do aluno agora. Confira a internet e tente de novo." });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt, portal]);

  // Entrou ou saiu (inclusive em outra aba): carrega a ficha de novo.
  useEffect(() => portal.onAuthChange(() => setAttempt((value) => value + 1)), [portal]);

  const refresh = useCallback(() => setAttempt((value) => value + 1), []);
  const signOut = useCallback(async () => {
    await portal.signOut();
    setState({ status: "signed-out" });
  }, [portal]);

  const value = useMemo(() => ({ state, portal, refresh, signOut }), [state, portal, refresh, signOut]);
  return <StudentSessionContext.Provider value={value}>{children}</StudentSessionContext.Provider>;
}

export function useStudentSession(): StudentSessionValue {
  const value = useContext(StudentSessionContext);
  if (!value) throw new Error("useStudentSession fora do StudentSessionProvider");
  return value;
}

export const useStudentPortal = (): StudentPortalService => useStudentSession().portal;

/** Ficha do aluno logado. Só use dentro das telas protegidas (o layout garante que existe e está ativa). */
export function useStudentMe(): StudentMe {
  const { state } = useStudentSession();
  if (state.status !== "signed-in" || !state.me) throw new Error("useStudentMe sem aluno logado");
  return state.me;
}

export const lessonPath = (id: string) => `${STUDENT_BASE_PATH}/aula/${id}`;
