import { useState, type FormEvent } from "react";
import { courseLessonSchema, saveCourseLesson } from "@/application/course-use-cases";
import { fieldErrorsOf } from "@/application/schemas";
import type { CourseLesson, CourseMaterial, CourseModule } from "@/domain/course";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { InlineError } from "../components/AdminUi";
import { SelectField, TextAreaField, ToggleField } from "../components/FormControls";
import { Modal } from "../components/Modal";
import { useMutation } from "../hooks";
import { localIsoDate } from "../lib/dates";
import { useToast } from "../toast";
import { LessonMaterials } from "./LessonMaterials";

/** Aula sendo criada (dentro de um módulo) ou editada. */
export type LessonTarget = { mode: "new"; moduleId: string } | { mode: "edit"; lesson: CourseLesson };

interface FormValues {
  moduleId: string;
  title: string;
  description: string;
  videoUrl: string;
  duration: string;
  hidden: boolean;
  isSample: boolean;
  releaseDate: string;
  releaseAfterDays: string;
}

const valuesOf = (target: LessonTarget): FormValues => {
  if (target.mode === "new") {
    return { moduleId: target.moduleId, title: "", description: "", videoUrl: "", duration: "", hidden: false, isSample: false, releaseDate: "", releaseAfterDays: "" };
  }
  const { lesson } = target;
  return {
    moduleId: lesson.moduleId,
    title: lesson.title,
    description: lesson.description,
    videoUrl: lesson.videoUrl ?? "",
    duration: lesson.durationMinutes === null ? "" : String(lesson.durationMinutes),
    hidden: lesson.hidden,
    isSample: lesson.isSample,
    releaseDate: lesson.releaseAt ? localIsoDate(new Date(lesson.releaseAt)) : "",
    releaseAfterDays: lesson.releaseAfterDays === null ? "" : String(lesson.releaseAfterDays),
  };
};

/** Campo numérico vazio vira nulo; texto que não é número vira NaN e a validação mostra o erro. */
const optionalNumber = (text: string): number | null => (text.trim() ? Number(text.trim()) : null);

/** A data do campo vale a partir da meia-noite no horário de quem cadastra. */
const releaseAtOf = (date: string): string | null => (date ? new Date(`${date}T00:00:00`).toISOString() : null);

const rawOf = (values: FormValues) => ({
  moduleId: values.moduleId,
  title: values.title,
  description: values.description,
  videoUrl: values.videoUrl || null,
  durationMinutes: optionalNumber(values.duration),
  hidden: values.hidden,
  isSample: values.isSample,
  releaseAt: releaseAtOf(values.releaseDate),
  releaseAfterDays: optionalNumber(values.releaseAfterDays),
});

interface LessonEditorDialogProps {
  target: LessonTarget | null;
  modules: readonly CourseModule[];
  materials: readonly CourseMaterial[];
  readOnly: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export function LessonEditorDialog({ target, modules, materials, readOnly, onClose, onChanged }: LessonEditorDialogProps) {
  const title = target?.mode === "edit" ? (readOnly ? target.lesson.title : "Editar aula") : "Nova aula";
  const key = target ? (target.mode === "edit" ? target.lesson.id : `new-${target.moduleId}`) : "none";
  return (
    <Modal open={target !== null} title={title} onClose={onClose}>
      {target && (
        <div className="space-y-6">
          <LessonForm key={key} target={target} modules={modules} readOnly={readOnly} onSaved={onChanged} onClose={onClose} />
          {target.mode === "edit" && (
            <LessonMaterials
              lessonId={target.lesson.id}
              materials={materials.filter((material) => material.lessonId === target.lesson.id)}
              readOnly={readOnly}
              onChanged={onChanged}
            />
          )}
          {target.mode === "new" && <p className="text-xs text-mist">Depois de salvar, abra a aula de novo para colocar PDF ou link.</p>}
        </div>
      )}
    </Modal>
  );
}

function LessonForm({
  target,
  modules,
  readOnly,
  onSaved,
  onClose,
}: {
  target: LessonTarget;
  modules: readonly CourseModule[];
  readOnly: boolean;
  onSaved: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [values, setValues] = useState<FormValues>(() => valuesOf(target));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation((deps, raw: unknown) => saveCourseLesson(deps, target.mode === "edit" ? target.lesson.id : null, raw));
  const set = <K extends keyof FormValues>(field: K, value: FormValues[K]) => setValues((current) => ({ ...current, [field]: value }));

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const raw = rawOf(values);
    const result = courseLessonSchema.safeParse(raw);
    setErrors(result.success ? {} : fieldErrorsOf(result.error));
    if (!result.success) return;
    if (!(await save.run(raw))) return;
    toast.show(target.mode === "edit" ? "Aula salva." : "Aula criada.");
    onSaved();
    onClose();
  };

  return (
    <form noValidate onSubmit={onSubmit} aria-busy={save.pending} className="space-y-4">
      <fieldset disabled={readOnly} className="space-y-4">
        <TextField label="Título da aula" name="title" maxLength={120} value={values.title} onChange={(event) => set("title", event.target.value)} error={errors.title} />
        <SelectField
          label="Módulo"
          name="moduleId"
          value={values.moduleId}
          options={modules.map((module) => ({ value: module.id, label: module.title }))}
          onChange={(event) => set("moduleId", event.target.value)}
          error={errors.moduleId}
        />
        <TextField
          label="Link do vídeo"
          name="videoUrl"
          type="url"
          inputMode="url"
          placeholder="https://"
          value={values.videoUrl}
          onChange={(event) => set("videoUrl", event.target.value)}
          hint="YouTube não listado, Vimeo, Google Drive ou Panda."
          error={errors.videoUrl}
        />
        <TextAreaField
          label="Descrição"
          name="description"
          rows={4}
          maxLength={5000}
          value={values.description}
          onChange={(event) => set("description", event.target.value)}
          error={errors.description}
        />
        <TextField
          label="Duração em minutos (opcional)"
          name="duration"
          type="number"
          inputMode="numeric"
          min={1}
          max={1440}
          value={values.duration}
          onChange={(event) => set("duration", event.target.value)}
          error={errors.durationMinutes}
        />
        <ToggleField label="Aula de amostra" description="Abre para qualquer pessoa na página de aulas de amostra." checked={values.isSample} onChange={(value) => set("isSample", value)} />
        <ToggleField label="Esconder aula" description="Fica guardada aqui, mas o aluno não vê." checked={values.hidden} onChange={(value) => set("hidden", value)} />
        <fieldset className="space-y-3 rounded-2xl border border-line p-3">
          <legend className="px-1 text-sm font-medium text-fog">Quando libera (opcional)</legend>
          <TextField
            label="Liberar a partir de"
            name="releaseDate"
            type="date"
            value={values.releaseDate}
            onChange={(event) => set("releaseDate", event.target.value)}
            error={errors.releaseAt}
            className="[color-scheme:dark]"
          />
          <TextField
            label="Ou dias depois da liberação do aluno"
            name="releaseAfterDays"
            type="number"
            inputMode="numeric"
            min={1}
            max={3650}
            value={values.releaseAfterDays}
            onChange={(event) => set("releaseAfterDays", event.target.value)}
            hint="Ex.: 7 libera uma semana depois que o aluno entrou. Com os dois preenchidos, vale o que vier depois."
            error={errors.releaseAfterDays}
          />
        </fieldset>
      </fieldset>
      {save.error && <InlineError message={save.error.message} />}
      {!readOnly && (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={save.pending}>
            Cancelar
          </Button>
          <Button type="submit" disabled={save.pending}>
            {save.pending ? "Salvando…" : target.mode === "edit" ? "Salvar aula" : "Criar aula"}
          </Button>
        </div>
      )}
    </form>
  );
}
