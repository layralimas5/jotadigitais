import { Copy, ExternalLink } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  courseSettingsSchema,
  saveCourseSettings,
} from "@/application/course-use-cases";
import { fieldErrorsOf } from "@/application/schemas";
import type { CourseSettings } from "@/domain/course";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { ErrorState } from "@/ui/components/StateViews";
import { FormSection, InlineError, LoadingBlock } from "../components/AdminUi";
import { TextAreaField } from "../components/FormControls";
import { useCopy } from "../emails/use-copy";
import { useMutation } from "../hooks";
import { useToast } from "../toast";
import {
  AccessDaysField,
  accessDaysOf,
  accessDaysValueOf,
  type AccessDaysValue,
} from "./AccessDaysField";
import { IconButton, ReadOnlyNotice } from "./StudentsUi";
import { useCourseAdmin, useReadOnly } from "./use-course-admin";

export const STUDENT_LOGIN_PATH = "/aluno/entrar";
export const STUDENT_SAMPLES_PATH = "/aluno/amostras";

export const studentLoginUrl = () =>
  `${window.location.origin}${STUDENT_LOGIN_PATH}`;

function LinkRow({
  label,
  description,
  path,
}: {
  label: string;
  description: string;
  path: string;
}) {
  const copy = useCopy();
  const url = `${window.location.origin}${path}`;
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-line-strong bg-ink px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-white">{label}</p>
        <p className="truncate text-xs text-mist">{url}</p>
        <p className="mt-0.5 text-xs text-mist">{description}</p>
      </div>
      <IconButton
        icon={Copy}
        label={`Copiar o link: ${label}`}
        onClick={() => void copy(url, "Link copiado.")}
      />
      <a
        href={path}
        target="_blank"
        rel="noreferrer"
        aria-label={`Abrir ${label} em outra aba`}
        title="Abrir em outra aba"
        className="grid size-9 shrink-0 place-items-center rounded-full text-mist hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-electric"
      >
        <ExternalLink aria-hidden className="size-4" />
      </a>
    </li>
  );
}

interface FormValues {
  title: string;
  welcomeTitle: string;
  welcomeMessage: string;
  access: AccessDaysValue;
}

const valuesOf = (settings: CourseSettings): FormValues => ({
  title: settings.title,
  welcomeTitle: settings.welcomeTitle,
  welcomeMessage: settings.welcomeMessage,
  access: accessDaysValueOf(settings.defaultAccessDays),
});

interface SettingsFormProps {
  settings: CourseSettings;
  readOnly: boolean;
  onSaved: () => void;
  /** Fica na coluna da direita, acima do prazo, para a tela larga não sobrar vazia. */
  aside: ReactNode;
}

function SettingsForm({
  settings,
  readOnly,
  onSaved,
  aside,
}: SettingsFormProps) {
  const toast = useToast();
  const [values, setValues] = useState<FormValues>(() => valuesOf(settings));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation(saveCourseSettings);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const raw = {
      title: values.title,
      welcomeTitle: values.welcomeTitle,
      welcomeMessage: values.welcomeMessage,
      defaultAccessDays: accessDaysOf(values.access),
    };
    const result = courseSettingsSchema.safeParse(raw);
    setErrors(result.success ? {} : fieldErrorsOf(result.error));
    if (!result.success) return;
    if (!(await save.run(raw))) return;
    toast.show("Configurações da área do aluno salvas.");
    onSaved();
  };

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      aria-busy={save.pending}
      className="grid gap-6 xl:grid-cols-2 xl:items-start"
    >
      <FormSection
        title="Boas-vindas"
        description="Aparecem no topo da área do aluno e na tela de login."
      >
        <div className="space-y-4">
          <TextField
            label="Nome da área do aluno"
            name="title"
            maxLength={80}
            disabled={readOnly}
            value={values.title}
            onChange={(event) =>
              setValues({ ...values, title: event.target.value })
            }
            error={errors.title}
          />
          <TextField
            label="Título das boas-vindas"
            name="welcomeTitle"
            maxLength={120}
            disabled={readOnly}
            value={values.welcomeTitle}
            onChange={(event) =>
              setValues({ ...values, welcomeTitle: event.target.value })
            }
            error={errors.welcomeTitle}
          />
          <TextAreaField
            label="Mensagem de boas-vindas"
            name="welcomeMessage"
            rows={6}
            maxLength={4000}
            disabled={readOnly}
            value={values.welcomeMessage}
            onChange={(event) =>
              setValues({ ...values, welcomeMessage: event.target.value })
            }
            error={errors.welcomeMessage}
          />
        </div>
      </FormSection>
      <div className="grid gap-6">
        {aside}
        <FormSection
          title="Prazo de acesso"
          description="Vem marcado quando você libera um aluno. Dá para mudar na hora, aluno por aluno."
        >
          <AccessDaysField
            legend="Prazo padrão"
            name="defaultAccess"
            value={values.access}
            onChange={(access) => !readOnly && setValues({ ...values, access })}
            error={errors.defaultAccessDays}
          />
        </FormSection>
      </div>
      {save.error && (
        <div className="xl:col-span-2">
          <InlineError message={save.error.message} />
        </div>
      )}
      {!readOnly && (
        <div className="flex justify-end xl:col-span-2">
          <Button type="submit" disabled={save.pending}>
            {save.pending ? "Salvando…" : "Salvar configurações"}
          </Button>
        </div>
      )}
    </form>
  );
}

function StudentLinks() {
  return (
    <section
      aria-labelledby="student-links"
      className="rounded-3xl border border-line bg-surface/60 p-5 sm:p-6"
    >
      <h2
        id="student-links"
        className="font-display text-base font-semibold text-white"
      >
        Links da área do aluno
      </h2>
      <p className="mt-1 text-xs text-mist">
        Mande para os alunos pelo WhatsApp ou coloque na bio.
      </p>
      <ul className="mt-5 grid gap-2">
        <LinkRow
          label="Login do aluno"
          description="Onde o aluno entra com o e-mail e a senha."
          path={STUDENT_LOGIN_PATH}
        />
        <LinkRow
          label="Aulas de amostra"
          description="Abre para qualquer pessoa: só as aulas marcadas como amostra."
          path={STUDENT_SAMPLES_PATH}
        />
      </ul>
    </section>
  );
}

/** Nome, boas-vindas, prazo padrão e os links para mandar aos alunos. */
export function CourseSettingsTab() {
  const readOnly = useReadOnly();
  const course = useCourseAdmin();
  return (
    <div className="space-y-6">
      {readOnly && <ReadOnlyNotice />}
      {course.status === "success" ? (
        <SettingsForm
          settings={course.data.settings}
          readOnly={readOnly}
          onSaved={course.reload}
          aside={<StudentLinks />}
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
          {course.status === "loading" && <LoadingBlock />}
          {course.status === "error" && (
            <ErrorState
              message={course.error.message}
              onRetry={course.reload}
            />
          )}
          <StudentLinks />
        </div>
      )}
    </div>
  );
}
