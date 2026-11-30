import { useState, type FormEvent } from "react";
import { grantStudent, studentGrantSchema } from "@/application/course-use-cases";
import { fieldErrorsOf } from "@/application/schemas";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { InlineError } from "../components/AdminUi";
import { useMutation } from "../hooks";
import { AccessDaysField, accessDaysOf, accessDaysValueOf, type AccessDaysValue } from "./AccessDaysField";
import type { IssuedCredentials } from "./CredentialsCard";

interface FormValues {
  name: string;
  email: string;
  whatsapp: string;
  access: AccessDaysValue;
}

interface GrantStudentFormProps {
  defaultAccessDays: number | null;
  onGranted: (credentials: IssuedCredentials) => void;
  onCancel: () => void;
}

/** Liberar aluno: o sistema cria o login com senha provisória (ou aproveita o que já existe com o e-mail). */
export function GrantStudentForm({ defaultAccessDays, onGranted, onCancel }: GrantStudentFormProps) {
  const [values, setValues] = useState<FormValues>({ name: "", email: "", whatsapp: "", access: accessDaysValueOf(defaultAccessDays) });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const grant = useMutation(grantStudent);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const raw = { name: values.name, email: values.email, whatsapp: values.whatsapp || null, accessDays: accessDaysOf(values.access) };
    const result = studentGrantSchema.safeParse(raw);
    setErrors(result.success ? {} : fieldErrorsOf(result.error));
    if (!result.success) return;
    const credentials = await grant.run(raw);
    if (!credentials) return;
    onGranted({ name: result.data.name, email: credentials.email, whatsapp: result.data.whatsapp, password: credentials.password });
  };

  return (
    <form noValidate onSubmit={onSubmit} aria-busy={grant.pending} className="space-y-4">
      <TextField
        label="Nome"
        name="name"
        autoComplete="off"
        maxLength={80}
        value={values.name}
        onChange={(event) => setValues({ ...values, name: event.target.value })}
        error={errors.name}
      />
      <TextField
        label="E-mail"
        name="email"
        type="email"
        autoComplete="off"
        inputMode="email"
        value={values.email}
        onChange={(event) => setValues({ ...values, email: event.target.value })}
        hint="É o login do aluno. Se o e-mail já tiver conta no site, ele entra com a senha que já usa."
        error={errors.email}
      />
      <TextField
        label="WhatsApp (opcional)"
        name="whatsapp"
        type="tel"
        inputMode="tel"
        placeholder="(11) 91234-5678"
        value={values.whatsapp}
        onChange={(event) => setValues({ ...values, whatsapp: event.target.value })}
        hint="Para mandar o acesso com um toque."
        error={errors.whatsapp}
      />
      <AccessDaysField legend="Prazo de acesso" name="grantAccess" value={values.access} onChange={(access) => setValues({ ...values, access })} error={errors.accessDays} />
      {grant.error && <InlineError message={grant.error.message} />}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={grant.pending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={grant.pending}>
          {grant.pending ? "Liberando…" : "Liberar acesso"}
        </Button>
      </div>
    </form>
  );
}
