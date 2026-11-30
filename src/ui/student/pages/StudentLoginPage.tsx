import { GraduationCap, KeyRound, MailCheck, PlayCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { container } from "@/app/container";
import { studentRequestPasswordReset, studentSignIn } from "@/application/course-use-cases";
import { ValidationError } from "@/application/schemas";
import { DEMO_STUDENT_EMAIL, DEMO_STUDENT_PASSWORD } from "@/infrastructure/demo/demo-course";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { PasswordField } from "@/ui/components/form/PasswordField";
import { useDocumentMeta } from "@/ui/hooks/useDocumentMeta";
import { FormAlert, StudentPublicShell, StudentSpinner } from "../components/StudentUi";
import { useCourseSamples, useCourseSettings } from "../hooks";
import { STUDENT_BASE_PATH, useStudentSession } from "../session";

type Mode = "sign-in" | "forgot" | "sent";

interface FromState {
  from?: string;
}

/** Erro de campo (validação) vai para o campo; o resto vira o aviso do formulário. */
function splitError(reason: unknown): { fields: Record<string, string>; message: string | null } {
  if (reason instanceof ValidationError) return { fields: reason.fieldErrors, message: null };
  return { fields: {}, message: reason instanceof Error ? reason.message : "Não foi possível entrar agora." };
}

function ForgotForm({ initialEmail, onSent, onBack }: { initialEmail: string; onSent: () => void; onBack: () => void }) {
  const { portal } = useStudentSession();
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await studentRequestPasswordReset(portal, email, `${window.location.origin}${STUDENT_BASE_PATH}/nova-senha`);
      onSent();
    } catch (reason) {
      console.error(reason);
      setError(reason instanceof Error ? reason.message : "Não foi possível enviar o link agora.");
    } finally {
      setPending(false);
    }
  };

  return (
    <form noValidate onSubmit={onSubmit} className="mt-6 space-y-4" aria-busy={pending}>
      <TextField
        label="E-mail"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={error ?? undefined}
      />
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Enviando…" : "Enviar link"}
      </Button>
      <button type="button" onClick={onBack} className="w-full rounded-md text-sm font-medium text-mist hover:text-white focus-visible:outline-2 focus-visible:outline-electric">
        Voltar para o login
      </button>
    </form>
  );
}

function SamplesLink() {
  const samples = useCourseSamples();
  if (samples.status !== "success" || samples.data.length === 0) return null;
  return (
    <Link
      to={`${STUDENT_BASE_PATH}/amostras`}
      className="mt-6 flex items-center justify-center gap-2 rounded-full border border-line-strong px-5 py-3 text-sm font-medium text-white transition-colors hover:border-white/30 hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-electric"
    >
      <PlayCircle aria-hidden className="size-4 text-electric" /> Ver aulas grátis
    </Link>
  );
}

export default function StudentLoginPage() {
  const settings = useCourseSettings();
  useDocumentMeta(`Entrar na ${settings.title}`);
  const { state, refresh, portal } = useStudentSession();
  const location = useLocation();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const destination = (location.state as FromState | null)?.from ?? STUDENT_BASE_PATH;

  if (state.status === "loading") return <StudentSpinner label="Verificando acesso" />;
  if (state.status === "signed-in" && state.me) return <Navigate to={destination} replace />;

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setFailure(null);
    setErrors({});
    try {
      await studentSignIn(portal, { email, password });
      // A sessão recarrega a ficha e a própria tela leva para as aulas (ou avisa se o login não é de aluno).
      refresh();
    } catch (reason) {
      console.error(reason);
      const { fields, message } = splitError(reason);
      setErrors(fields);
      setFailure(message);
    } finally {
      setPending(false);
    }
  };

  const title = mode === "sign-in" ? settings.title : mode === "forgot" ? "Recuperar senha" : "Confira o seu e-mail";
  const Icon = mode === "sign-in" ? GraduationCap : mode === "forgot" ? KeyRound : MailCheck;

  return (
    <StudentPublicShell>
      <div className="mt-8 rounded-3xl border border-line bg-surface p-6 sm:p-7">
        <h1 className="flex items-center gap-2 font-display text-xl font-semibold text-white">
          <Icon aria-hidden className="size-5 shrink-0 text-electric" />
          {title}
        </h1>

        {mode === "sent" && (
          <div className="mt-3 space-y-5">
            <p className="text-sm text-fog">Se o e-mail tiver acesso, chega um link para criar uma senha nova. Olhe também o spam.</p>
            <Button variant="secondary" className="w-full" onClick={() => setMode("sign-in")}>
              Voltar para o login
            </Button>
          </div>
        )}
        {mode === "forgot" && (
          <>
            <p className="mt-1.5 text-sm text-mist">Enviamos um link para você criar uma senha nova.</p>
            <ForgotForm initialEmail={email} onSent={() => setMode("sent")} onBack={() => setMode("sign-in")} />
          </>
        )}
        {mode === "sign-in" && (
          <>
            <p className="mt-1.5 text-sm text-mist">Entre com o e-mail e a senha que a loja te mandou.</p>
            {state.status === "signed-in" && !state.me && (
              <div className="mt-4">
                <FormAlert>O e-mail {state.email} não tem acesso à área do aluno.</FormAlert>
              </div>
            )}
            <form noValidate onSubmit={onSubmit} className="mt-6 space-y-4" aria-busy={pending}>
              <TextField
                label="E-mail"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                error={errors.email}
              />
              <div>
                <PasswordField label="Senha" name="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} error={errors.password} />
                <div className="mt-2 flex justify-end">
                  <button type="button" onClick={() => setMode("forgot")} className="rounded-md text-sm font-medium text-electric hover:text-white focus-visible:outline-2 focus-visible:outline-electric">
                    Esqueceu sua senha?
                  </button>
                </div>
              </div>
              {failure && <FormAlert>{failure}</FormAlert>}
              <Button type="submit" size="lg" className="w-full" disabled={pending}>
                {pending ? "Entrando…" : "Entrar"}
              </Button>
            </form>
            {container.mode === "demo" && (
              <p className="mt-4 rounded-xl border border-line bg-ink/60 px-4 py-3 text-xs text-mist">
                Demonstração: {DEMO_STUDENT_EMAIL} / {DEMO_STUDENT_PASSWORD}
              </p>
            )}
          </>
        )}
      </div>
      {mode === "sign-in" && <SamplesLink />}
    </StudentPublicShell>
  );
}
