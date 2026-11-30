import { GraduationCap, House, LogOut, MessageCircle, ShieldAlert, TimerOff, UserRound } from "lucide-react";
import { Suspense } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import type { StudentAccess } from "@/domain/course";
import { Button } from "@/ui/components/Button";
import { Logo } from "@/ui/components/Logo";
import { StoreSettingsProvider, useStoreSettings } from "@/ui/hooks/useStoreSettings";
import { cn } from "@/ui/lib/cn";
import { CenteredCard, StudentSpinner } from "./components/StudentUi";
import { formatDay } from "./format";
import { useCourseSettings, useStudentAppHead } from "./hooks";
import { STUDENT_BASE_PATH, STUDENT_LOGIN_PATH, StudentSessionProvider, useStudentSession } from "./session";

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

function AccessProblem({ access, accessUntil, onSignOut }: { access: Exclude<StudentAccess, "active">; accessUntil: string | null; onSignOut: () => void }) {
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
        <Button variant="ghost" onClick={onSignOut}>
          Sair
        </Button>
      </div>
    </CenteredCard>
  );
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-electric sm:px-3",
    isActive ? "bg-white/[0.08] text-white" : "text-mist hover:text-white",
  );

function StudentHeader({ onSignOut }: { onSignOut: () => void }) {
  const settings = useCourseSettings();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-black/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-2 px-4 sm:h-16 sm:px-6">
        <Link to={STUDENT_BASE_PATH} aria-label={`${settings.title}, início`} className="flex min-w-0 items-center gap-2.5 rounded-md">
          <Logo />
          <span className="flex min-w-0 items-center gap-1.5 font-display text-[0.68rem] font-semibold tracking-[0.12em] text-mist uppercase max-[340px]:hidden">
            <GraduationCap aria-hidden className="size-3.5 shrink-0 text-electric" />
            <span className="truncate">{settings.title}</span>
          </span>
        </Link>
        <nav aria-label="Área do aluno" className="flex shrink-0 items-center gap-0.5">
          <NavLink to={STUDENT_BASE_PATH} end className={navLinkClass}>
            <House aria-hidden className="size-4" /> <span className="max-sm:sr-only">Início</span>
          </NavLink>
          <NavLink to={`${STUDENT_BASE_PATH}/perfil`} className={navLinkClass}>
            <UserRound aria-hidden className="size-4" /> <span className="max-sm:sr-only">Perfil</span>
          </NavLink>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-mist sm:px-3 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-electric"
          >
            <LogOut aria-hidden className="size-4" /> <span className="max-sm:sr-only">Sair</span>
          </button>
        </nav>
      </div>
    </header>
  );
}

/** Telas do aluno logado e com acesso valendo. Os outros casos ganham uma tela clara do que fazer. */
export function StudentProtected() {
  const { state, refresh, signOut } = useStudentSession();
  const location = useLocation();
  const leave = () => void signOut();

  if (state.status === "loading") return <StudentSpinner label="Abrindo a área do aluno" />;
  if (state.status === "error") {
    return (
      <CenteredCard title="Não deu para abrir">
        <p>{state.message}</p>
        <Button onClick={refresh}>Tentar de novo</Button>
      </CenteredCard>
    );
  }
  if (state.status === "signed-out") return <Navigate to={STUDENT_LOGIN_PATH} replace state={{ from: location.pathname }} />;
  if (!state.me) {
    return (
      <CenteredCard title="Este login não é de aluno">
        <p>O e-mail {state.email} não tem acesso à área do aluno. Se você comprou, fale com a loja para liberar.</p>
        <div className="flex flex-col items-center gap-2">
          <ContactStore />
          <Button variant="ghost" onClick={leave}>
            Sair
          </Button>
        </div>
      </CenteredCard>
    );
  }
  if (state.me.access !== "active") return <AccessProblem access={state.me.access} accessUntil={state.me.accessUntil} onSignOut={leave} />;

  return (
    <div className="min-h-screen bg-ink">
      <StudentHeader onSignOut={leave} />
      <main id="conteudo" className="mx-auto max-w-4xl px-4 pt-5 pb-20 sm:px-6 sm:pt-8">
        <Suspense fallback={<StudentSpinner />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
