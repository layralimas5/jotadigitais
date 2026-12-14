import { Pencil } from "lucide-react";
import { Link } from "react-router-dom";
import { fillTemplate } from "@/domain/message-template";
import { TextField } from "@/ui/components/form/Fields";
import { useMessageTemplates } from "../hooks";
import { WHATSAPP_PATH } from "../navigation";

const TEMPLATES_PATH = `${WHATSAPP_PATH}?aba=mensagens`;
const SAMPLE_EMAIL = "conta.vinculada@gmail.com";

interface ReferenceEmailFieldProps {
  value: string;
  /** E-mail de login preenchido acima: se for o mesmo, o de conferência não vai na entrega. */
  loginEmail: string;
  error?: string;
  onChange: (value: string) => void;
}

const sameEmail = (a: string, b: string) => a !== "" && a.toLowerCase() === b.toLowerCase();

/**
 * E-mail vinculado à conta, anotado só para conferência. Nunca aparece no site; na entrega vai com o aviso do modelo
 * "E-mail de conferência" (não precisa entrar nele), que tem atalho para editar.
 */
export function ReferenceEmailField({ value, loginEmail, error, onChange }: ReferenceEmailFieldProps) {
  const { reference_email_line: line } = useMessageTemplates();
  const email = value.trim();
  const repeatsLogin = sameEmail(email, loginEmail.trim());
  const preview = fillTemplate(line, { email_conferencia: email || SAMPLE_EMAIL });
  return (
    <div>
      <TextField
        label="E-mail de conferência (opcional)"
        name="access.referenceEmail"
        type="email"
        inputMode="email"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={254}
        placeholder={SAMPLE_EMAIL}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        error={error}
        hint="O e-mail vinculado à conta, só para saber qual é. Fica só aqui no painel, nunca aparece no site."
      />
      <p className="mt-2 text-xs leading-relaxed whitespace-pre-line text-mist">
        {repeatsLogin
          ? "É o mesmo e-mail do login acima: não vai como conferência na entrega, porque esse o comprador usa para entrar."
          : `${email ? "Vai na entrega:" : "Preenchido, vai na entrega assim:"} ${preview}`}
      </p>
      <Link to={TEMPLATES_PATH} className="mt-1.5 inline-flex items-center gap-1 text-xs text-electric-soft underline-offset-4 hover:underline">
        <Pencil aria-hidden className="size-3" /> Editar o aviso
      </Link>
    </div>
  );
}
