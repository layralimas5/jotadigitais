import { useState, type FormEvent } from "react";
import { studentUpdatePassword } from "@/application/course-use-cases";
import { PASSWORD_RULE_HINT, ValidationError } from "@/application/schemas";
import { Button } from "@/ui/components/Button";
import { PasswordField } from "@/ui/components/form/PasswordField";
import { useStudentSession } from "../session";
import { FormAlert } from "./StudentUi";

/** Senha nova com confirmação (link do e-mail e Perfil usam o mesmo formulário). */
export function PasswordForm({ submitLabel, onSaved }: { submitLabel: string; onSaved: () => void }) {
  const { portal } = useStudentSession();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setErrors({});
    setFailure(null);
    try {
      await studentUpdatePassword(portal, { password, confirm });
      setPassword("");
      setConfirm("");
      onSaved();
    } catch (reason) {
      console.error(reason);
      if (reason instanceof ValidationError) setErrors(reason.fieldErrors);
      else setFailure(reason instanceof Error ? reason.message : "Não foi possível trocar a senha.");
    } finally {
      setPending(false);
    }
  };

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-4" aria-busy={pending}>
      <PasswordField
        label="Senha nova"
        name="password"
        autoComplete="new-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={errors.password}
        hint={PASSWORD_RULE_HINT}
      />
      <PasswordField label="Repita a senha" name="confirm" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} error={errors.confirm} />
      {failure && <FormAlert>{failure}</FormAlert>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Salvando…" : submitLabel}
      </Button>
    </form>
  );
}
