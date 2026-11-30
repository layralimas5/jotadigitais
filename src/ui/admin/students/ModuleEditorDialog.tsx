import { useState, type FormEvent } from "react";
import { courseModuleSchema, saveCourseModule } from "@/application/course-use-cases";
import { fieldErrorsOf } from "@/application/schemas";
import type { CourseModule, CourseModuleData } from "@/domain/course";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { InlineError } from "../components/AdminUi";
import { TextAreaField, ToggleField } from "../components/FormControls";
import { Modal } from "../components/Modal";
import { useMutation } from "../hooks";
import { useToast } from "../toast";

/** Módulo sendo criado ("new") ou editado. */
export type ModuleTarget = "new" | CourseModule;

const EMPTY: CourseModuleData = { title: "", description: "", hidden: false };

export function ModuleEditorDialog({ target, onClose, onSaved }: { target: ModuleTarget | null; onClose: () => void; onSaved: () => void }) {
  const editing = target !== null && target !== "new" ? target : null;
  return (
    <Modal open={target !== null} title={editing ? "Editar módulo" : "Novo módulo"} onClose={onClose}>
      {target !== null && <ModuleForm key={editing?.id ?? "new"} editing={editing} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function ModuleForm({ editing, onClose, onSaved }: { editing: CourseModule | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [values, setValues] = useState<CourseModuleData>(editing ? { title: editing.title, description: editing.description, hidden: editing.hidden } : EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation((deps, raw: unknown) => saveCourseModule(deps, editing?.id ?? null, raw));

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = courseModuleSchema.safeParse(values);
    setErrors(result.success ? {} : fieldErrorsOf(result.error));
    if (!result.success) return;
    if (!(await save.run(values))) return;
    toast.show(editing ? "Módulo salvo." : "Módulo criado. Agora é só colocar as aulas.");
    onSaved();
    onClose();
  };

  return (
    <form noValidate onSubmit={onSubmit} aria-busy={save.pending} className="space-y-4">
      <TextField
        label="Nome do módulo"
        name="title"
        maxLength={120}
        placeholder="Ex.: Comece por aqui"
        value={values.title}
        onChange={(event) => setValues({ ...values, title: event.target.value })}
        error={errors.title}
      />
      <TextAreaField
        label="Descrição (opcional)"
        name="description"
        rows={3}
        maxLength={1000}
        value={values.description}
        onChange={(event) => setValues({ ...values, description: event.target.value })}
        error={errors.description}
      />
      <ToggleField
        label="Esconder módulo"
        description="O módulo e as aulas dele somem para o aluno até você mostrar de novo."
        checked={values.hidden}
        onChange={(hidden) => setValues({ ...values, hidden })}
      />
      {save.error && <InlineError message={save.error.message} />}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={save.pending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={save.pending}>
          {save.pending ? "Salvando…" : editing ? "Salvar módulo" : "Criar módulo"}
        </Button>
      </div>
    </form>
  );
}
