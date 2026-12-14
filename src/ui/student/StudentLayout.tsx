import { MessageCircle, ShieldAlert, TimerOff } from "lucide-react";
import { Suspense, type ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import type { StudentAccess } from "@/domain/course";
import { Button } from "@/ui/components/Button";
import { StoreSettingsProvider, useStoreSettings } from "@/ui/hooks/useStoreSettings";
import { PreviewBar, StudentShell } from "./components/StudentShell";
import { CenteredCard, StudentSpinner } from "./components/StudentUi";
import { formatDay } from "./format";
import { useStudentAppHead } from "./hooks";
import { STUDENT_LOGIN_PATH, StudentSessionProvider, useStudentSession, type StudentPreview } from "./session";

/** Raiz de /aluno: sessão própria do aluno, separada do painel da loja e do painel do afiliado. Vira app no celular. */
export function StudentRoot() {
  useStudentAppHead();
  return (
    <StoreSettingsProvider>
      <StudentSessionProvider>
        <Suspense fallback={<StudentSpinner />}>
          <Outlet />
        </Suspense>
      </StudentSessionProvider>
    </StoreSettingsProvider>
  );
}

/** Botão para falar com a loja (WhatsApp salvo em Site); sem número salvo, só o texto. */
function ContactStore() {
  const { whatsappUrl } = useStoreSettings();
  if (!whatsappUrl) return <p>Fale com a Jota Digitais pelo WhatsApp da loja.</p>;
  return (
    <a
      href={whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-electric px-6 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric"
    >
      <MessageCircle aria-hidden className="size-4" /> Falar com a loja no WhatsApp
    </a>
  );
}

/** Sem `onSignOut` (visualização pela desenvolvedora), a tela fica sem o botão de sair. */
function AccessProblem({ access, accessUntil, onSignOut }: { access: Exclude<StudentAccess, "active">; accessUntil: string | null; onSignOut?: () => void }) {
  const blocked = access === "blocked";
  return (
    <CenteredCard
      title={blocked ? "Seu acesso está pausado" : "Seu acesso venceu"}
      icon={blocked ? <ShieldAlert aria-hidden className="size-8 text-amber-300" /> : <TimerOff aria-hidden className="size-8 text-amber-300" />}
    >
      <p>
        {blocked
          ? "A loja pausou o seu acesso à área do aluno. Fale com a gente para entender e liberar de novo."
          : `O seu acesso foi até ${accessUntil ? formatDay(accessUntil) : "a data combinada"}. Para continuar assistindo, fale com a loja para renovar.`}
      </p>
      <div className="flex flex-col items-center gap-2">
        <ContactStore />
        {onSignOut && (
          <Button variant="ghost" onClick={onSignOut}>
            Sair
          </Button>
        )}
      </div>
    </CenteredCard>
  );
}

/** Na visualização, a faixa fica em cima de qualquer tela (inclusive a de acesso vencido ou bloqueado). */
function WithPreviewBar({ preview, name, children }: { preview: StudentPreview | null; name: string | null; children: ReactNode }) {
  if (!preview) return children;
  return (
    <>
      <PreviewBar name={name} backPath={preview.backPath} />
      {children}
    </>
  );
}

/** Telas do aluno logado e com acesso valendo. Os outros casos ganham uma tela clara do que fazer. */
export function StudentProtected() {
  const { state, preview } = useStudentSession();
  const me = state.status === "signed-in" ? state.me : null;
  // Com acesso valendo, a própria casca mostra a faixa da visualização acima do topo.
  if (me?.access === "active") return <StudentGate />;
  return (
    <WithPreviewBar preview={preview} name={me?.name ?? null}>
      <StudentGate />
    </WithPreviewBar>
  );
}

function StudentGate() {
  const { state, refresh, signOut, preview } = useStudentSession();
  const location = useLocation();
  // Na visualização não existe sair: a volta é pela faixa.
  const leave = preview ? undefined : () => void signOut();

  if (state.status === "loading") return <StudentSpinner label="Abrindo a área do aluno" />;
  if (state.status === "error") {
    return (
      <CenteredCard title="Não deu para abrir">
        <p>{state.message}</p>
        <Button onClick={refresh}>Tentar de novo</Button>
      </CenteredCard>
    );
  }
  if (state.status === "signed-out") {
    if (preview) {
      return (
        <CenteredCard title="Aluno não encontrado">
          <p>Esse aluno não está mais na lista. Volte aos alunos e atualize a lista.</p>
        </CenteredCard>
      );
    }
    return <Navigate to={STUDENT_LOGIN_PATH} replace state={{ from: location.pathname }} />;
  }
  if (!state.me) {
    return (
      <CenteredCard title="Este login não é de aluno">
        <p>O e-mail {state.email} não tem acesso à área do aluno. Se você comprou, fale com a loja para liberar.</p>
        <div className="flex flex-col items-center gap-2">
          <ContactStore />
          {leave && (
            <Button variant="ghost" onClick={leave}>
              Sair
            </Button>
          )}
        </div>
      </CenteredCard>
    );
  }
  if (state.me.access !== "active") return <AccessProblem access={state.me.access} accessUntil={state.me.accessUntil} onSignOut={leave} />;

  return (
    <StudentShell me={state.me}>
      <Suspense fallback={<StudentSpinner />}>
        <Outlet />
      </Suspense>
    </StudentShell>
  );
}
