import { CalendarClock, CheckCircle2, LogOut, Mail, UserRound } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/ui/components/Button";
import { useDocumentMeta } from "@/ui/hooks/useDocumentMeta";
import { PasswordForm } from "../components/PasswordForm";
import { formatDay } from "../format";
import { PreviewHint } from "../components/StudentUi";
import { useStudentMe, useStudentSession } from "../session";

function InfoRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-3">
      <span className="mt-0.5 text-electric">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs text-mist">{label}</dt>
        <dd className="text-sm font-medium break-words text-white">{children}</dd>
      </div>
    </div>
  );
}

export default function StudentProfilePage() {
  useDocumentMeta("Configurações");
  const me = useStudentMe();
  const { signOut, preview } = useStudentSession();
  const [saved, setSaved] = useState(false);

  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-semibold tracking-tight text-white">Configurações</h1>

      <section aria-labelledby="meus-dados" className="rounded-3xl border border-line bg-surface/60 p-5 sm:p-6">
        <h2 id="meus-dados" className="font-display text-lg font-semibold text-white">
          Meus dados
        </h2>
        <dl className="mt-2 divide-y divide-line">
          <InfoRow icon={<UserRound aria-hidden className="size-4" />} label="Nome">
            {me.name}
          </InfoRow>
          <InfoRow icon={<Mail aria-hidden className="size-4" />} label="E-mail">
            {me.email}
          </InfoRow>
          <InfoRow icon={<CalendarClock aria-hidden className="size-4" />} label="Acesso">
            {me.accessUntil ? `Até ${formatDay(me.accessUntil)}` : "Vitalício"}
          </InfoRow>
        </dl>
        <p className="mt-3 text-xs text-mist">Para mudar nome ou e-mail, fale com a loja.</p>
      </section>

      <section aria-labelledby="trocar-senha" className="rounded-3xl border border-line bg-surface/60 p-5 sm:p-6">
        <h2 id="trocar-senha" className="font-display text-lg font-semibold text-white">
          Trocar a senha
        </h2>
        <p className="mt-1 mb-5 text-sm text-mist">Se você entrou com a senha provisória da loja, troque por uma sua.</p>
        {preview ? (
          <PreviewHint>Só leitura: a troca de senha fica com o aluno. O formulário aparece para ele aqui.</PreviewHint>
        ) : (
          <>
            <PasswordForm submitLabel="Salvar senha nova" onSaved={() => setSaved(true)} />
            <p role="status" aria-live="polite" className="mt-3 text-sm">
              {saved && (
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <CheckCircle2 aria-hidden className="size-4" /> Senha trocada. Use a nova no próximo login.
                </span>
              )}
            </p>
          </>
        )}
      </section>

      {!preview && (
        <Button variant="secondary" className="w-full sm:w-auto" onClick={() => void signOut()}>
          <LogOut aria-hidden className="size-4" /> Sair da área do aluno
        </Button>
      )}
    </div>
  );
}
