import { KeyRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useDocumentMeta } from "@/ui/hooks/useDocumentMeta";
import { PasswordForm } from "../components/PasswordForm";
import { StudentPublicShell, StudentSpinner } from "../components/StudentUi";
import { STUDENT_BASE_PATH, STUDENT_LOGIN_PATH, useStudentSession } from "../session";

/** Destino do link "Esqueceu sua senha?": a sessão vem no próprio link e só dá para criar a senha nova. */
export default function StudentNewPasswordPage() {
  useDocumentMeta("Nova senha da área do aluno");
  const { state, refresh } = useStudentSession();
  const navigate = useNavigate();

  if (state.status === "loading") return <StudentSpinner label="Conferindo o link" />;

  return (
    <StudentPublicShell>
      <div className="mt-8 rounded-3xl border border-line bg-surface p-6 sm:p-7">
        <h1 className="flex items-center gap-2 font-display text-xl font-semibold text-white">
          <KeyRound aria-hidden className="size-5 text-electric" /> Criar senha nova
        </h1>
        {state.status !== "signed-in" ? (
          <div className="mt-3 space-y-5 text-sm text-fog">
            <p>Este link expirou ou já foi usado. Peça outro na tela de login.</p>
            <Link to={STUDENT_LOGIN_PATH} className="font-medium text-electric hover:text-white">
              Ir para o login
            </Link>
          </div>
        ) : (
          <div className="mt-6">
            <PasswordForm
              submitLabel="Salvar senha e entrar"
              onSaved={() => {
                refresh();
                navigate(STUDENT_BASE_PATH, { replace: true });
              }}
            />
          </div>
        )}
      </div>
    </StudentPublicShell>
  );
}
