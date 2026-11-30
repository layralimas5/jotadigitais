import { Megaphone, Pencil, Pin, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { courseAnnouncementSchema, removeCourseAnnouncement, saveCourseAnnouncement } from "@/application/course-use-cases";
import { fieldErrorsOf } from "@/application/schemas";
import type { CourseAnnouncement, CourseAnnouncementData } from "@/domain/course";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { InlineError, LoadingBlock } from "../components/AdminUi";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { TextAreaField, ToggleField } from "../components/FormControls";
import { useMutation } from "../hooks";
import { formatDate } from "../lib/dates";
import { useToast } from "../toast";
import { IconButton, ReadOnlyNotice } from "./StudentsUi";
import { useCourseAdmin, useReadOnly } from "./use-course-admin";

const EMPTY: CourseAnnouncementData = { title: "", body: "", pinned: false };

function AnnouncementForm({ editing, onDone, onCancel }: { editing: CourseAnnouncement | null; onDone: () => void; onCancel: () => void }) {
  const toast = useToast();
  const [values, setValues] = useState<CourseAnnouncementData>(editing ?? EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation((deps, raw: unknown) => saveCourseAnnouncement(deps, editing?.id ?? null, raw));

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = courseAnnouncementSchema.safeParse(values);
    setErrors(result.success ? {} : fieldErrorsOf(result.error));
    if (!result.success) return;
    if (!(await save.run(values))) return;
    toast.show(editing ? "Recado atualizado." : "Recado publicado na área do aluno.");
    onDone();
  };

  return (
    <form noValidate onSubmit={onSubmit} aria-busy={save.pending} className="space-y-4 rounded-3xl border border-line bg-surface p-4 sm:p-5">
      <TextField
        label="Título"
        name="title"
        maxLength={120}
        placeholder="Ex.: Aula nova no ar"
        value={values.title}
        onChange={(event) => setValues({ ...values, title: event.target.value })}
        error={errors.title}
      />
      <TextAreaField
        label="Recado"
        name="body"
        rows={4}
        maxLength={4000}
        value={values.body}
        onChange={(event) => setValues({ ...values, body: event.target.value })}
        error={errors.body}
      />
      <ToggleField label="Fixar no topo" checked={values.pinned} onChange={(pinned) => setValues({ ...values, pinned })} />
      {save.error && <InlineError message={save.error.message} />}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={save.pending}>
          {save.pending ? "Salvando…" : editing ? "Salvar recado" : "Publicar"}
        </Button>
      </div>
    </form>
  );
}

/** Mural da área do aluno: o que o Jota publica aparece na tela inicial de todo aluno. */
export function CourseMuralTab() {
  const toast = useToast();
  const readOnly = useReadOnly();
  const course = useCourseAdmin();
  const [editing, setEditing] = useState<CourseAnnouncement | "new" | null>(null);
  const [removing, setRemoving] = useState<CourseAnnouncement | null>(null);
  const remove = useMutation(async (deps, id: string) => {
    await removeCourseAnnouncement(deps, id);
    return true;
  });

  const done = () => {
    setEditing(null);
    course.reload();
  };

  const confirmRemove = async () => {
    if (!removing || !(await remove.run(removing.id))) return;
    toast.show("Recado apagado.");
    setRemoving(null);
    course.reload();
  };

  const announcements = course.status === "success" ? course.data.announcements : [];

  return (
    <div className="space-y-5">
      {readOnly ? (
        <ReadOnlyNotice />
      ) : editing === null ? (
        <Button onClick={() => setEditing("new")}>
          <Plus aria-hidden className="size-4" /> Novo recado
        </Button>
      ) : (
        <AnnouncementForm key={editing === "new" ? "new" : editing.id} editing={editing === "new" ? null : editing} onDone={done} onCancel={() => setEditing(null)} />
      )}

      {course.status === "loading" && <LoadingBlock />}
      {course.status === "error" && <ErrorState message={course.error.message} onRetry={course.reload} />}
      {course.status === "success" && announcements.length === 0 && editing === null && (
        <EmptyState title="Mural vazio" description="Use o mural para avisar os alunos de aula nova, live marcada ou mudança no curso." />
      )}
      {announcements.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2 lg:items-start">
          {announcements.map((item) => (
            <li key={item.id} className="rounded-3xl border border-line bg-surface/60 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 font-semibold text-white">
                    {item.pinned ? <Pin aria-label="Fixado" className="size-4 shrink-0 text-electric" /> : <Megaphone aria-hidden className="size-4 shrink-0 text-mist" />}
                    <span className="truncate">{item.title}</span>
                  </h3>
                  <p className="mt-0.5 text-xs text-mist">{formatDate(item.createdAt)}</p>
                </div>
                {!readOnly && (
                  <div className="flex shrink-0 gap-1">
                    <IconButton icon={Pencil} label={`Editar ${item.title}`} onClick={() => setEditing(item)} />
                    <IconButton icon={Trash2} tone="danger" label={`Apagar ${item.title}`} onClick={() => setRemoving(item)} />
                  </div>
                )}
              </div>
              <p className="mt-3 text-sm whitespace-pre-line text-fog">{item.body}</p>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={removing !== null}
        title="Apagar este recado?"
        description="Ele some da área de todos os alunos."
        confirmLabel="Apagar"
        pending={remove.pending}
        onConfirm={() => void confirmRemove()}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
