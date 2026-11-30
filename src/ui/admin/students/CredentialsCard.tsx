import { Copy, KeyRound, MessageCircle, X } from "lucide-react";
import { studentAccessMessage } from "@/domain/course";
import { buttonClasses } from "@/ui/components/Button";
import { useCopy } from "../emails/use-copy";
import { whatsappChatUrl } from "../lib/whatsapp";
import { studentLoginUrl } from "./CourseSettingsTab";
import { IconButton } from "./StudentsUi";

/** Acesso que acabou de ser criado (ou trocado): aparece uma vez só, para o Jota mandar ao aluno. */
export interface IssuedCredentials {
  name: string;
  email: string;
  whatsapp: string | null;
  /** Nula quando a pessoa já tinha login: entra com a senha que já usa. */
  password: string | null;
}

/** Sem número salvo, o WhatsApp abre para escolher a conversa. */
const whatsappLinkOf = (phone: string | null, text: string) => (phone ? whatsappChatUrl(phone, text) : `https://wa.me/?text=${encodeURIComponent(text)}`);

export function CredentialsCard({ credentials, courseTitle, onClose }: { credentials: IssuedCredentials; courseTitle: string; onClose: () => void }) {
  const copy = useCopy();
  const message = studentAccessMessage({ ...credentials, loginUrl: studentLoginUrl(), courseTitle });
  return (
    <section aria-labelledby="issued-access" role="status" className="rounded-3xl border border-emerald-400/30 bg-emerald-400/[0.06] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="issued-access" className="flex items-center gap-2 font-semibold text-white">
            <KeyRound aria-hidden className="size-4 text-emerald-300" /> Acesso de {credentials.name}
          </h2>
          <p className="mt-1 text-xs text-mist">
            {credentials.password ? "Anote ou mande agora: a senha provisória não aparece de novo." : "Essa pessoa já tinha login no site e entra com a senha que já usa."}
          </p>
        </div>
        <IconButton icon={X} label="Fechar o acesso" onClick={onClose} />
      </div>
      <dl className="mt-4 grid gap-2 text-sm">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-line-strong bg-ink px-4 py-2.5">
          <div className="min-w-0">
            <dt className="text-xs text-mist">E-mail</dt>
            <dd className="truncate text-white">{credentials.email}</dd>
          </div>
          <IconButton icon={Copy} label="Copiar o e-mail" onClick={() => void copy(credentials.email, "E-mail copiado.")} />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-line-strong bg-ink px-4 py-2.5">
          <div className="min-w-0">
            <dt className="text-xs text-mist">Senha provisória</dt>
            <dd className="font-mono text-white">{credentials.password ?? "usa a senha que já tem"}</dd>
          </div>
          {credentials.password && <IconButton icon={Copy} label="Copiar a senha" onClick={() => void copy(credentials.password ?? "", "Senha copiada.")} />}
        </div>
      </dl>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <a href={whatsappLinkOf(credentials.whatsapp, message)} target="_blank" rel="noreferrer" className={buttonClasses({ className: "w-full sm:w-auto" })}>
          <MessageCircle aria-hidden className="size-4" /> Enviar pelo WhatsApp
        </a>
        <button type="button" onClick={() => void copy(message, "Mensagem copiada.")} className={buttonClasses({ variant: "secondary", className: "w-full sm:w-auto" })}>
          <Copy aria-hidden className="size-4" /> Copiar mensagem
        </button>
      </div>
    </section>
  );
}
