import { Plus } from "lucide-react";
import { useState } from "react";
import { removeCourseLesson, removeCourseModule, reorderCourseLessons, reorderCourseModules, type CourseAdminData } from "@/application/course-use-cases";
import type { CourseLesson, CourseModule } from "@/domain/course";
import { Button } from "@/ui/components/Button";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { InlineError, LoadingBlock } from "../components/AdminUi";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useMutation } from "../hooks";
import { useToast } from "../toast";
import { LessonEditorDialog, type LessonTarget } from "./LessonEditorDialog";
import { ModuleCard } from "./ModuleCard";
import { ModuleEditorDialog, type ModuleTarget } from "./ModuleEditorDialog";
import { ReadOnlyNotice } from "./StudentsUi";
import { useCourseAdmin, useReadOnly } from "./use-course-admin";

/** Ids na ordem nova depois de mover um item uma posição para cima (-1) ou para baixo (1). */
export function movedIds(ids: readonly string[], id: string, direction: -1 | 1): string[] | null {
  const from = ids.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= ids.length) return null;
  const next = [...ids];
  [next[from], next[to]] = [next[to] as string, next[from] as string];
  return next;
}

type Removal = { kind: "module"; module: CourseModule } | { kind: "lesson"; lesson: CourseLesson };

function useContentActions(onChanged: () => void) {
  const toast = useToast();
  const moveModules = useMutation(async (deps, ids: readonly string[]) => {
    await reorderCourseModules(deps, ids);
    return true;
  });
  const moveLessons = useMutation(async (deps, ids: readonly string[]) => {
    await reorderCourseLessons(deps, ids);
    return true;
  });
  const remove = useMutation(async (deps, removal: Removal) => {
    if (removal.kind === "module") await removeCourseModule(deps, removal.module.id);
    else await removeCourseLesson(deps, removal.lesson.id);
    return true;
  });

  const reorder = async (run: (ids: readonly string[]) => Promise<boolean | undefined>, ids: string[] | null) => {
    if (ids && (await run(ids))) onChanged();
  };

  const removeItem = async (removal: Removal): Promise<boolean> => {
    if (!(await remove.run(removal))) return false;
    toast.show(removal.kind === "module" ? "Módulo apagado com as aulas dele." : "Aula apagada.");
    onChanged();
    return true;
  };

  return {
    busy: moveModules.pending || moveLessons.pending,
    error: moveModules.error ?? moveLessons.error,
    removing: remove.pending,
    removeError: remove.error,
    reorderModules: (ids: string[] | null) => reorder(moveModules.run, ids),
    reorderLessons: (ids: string[] | null) => reorder(moveLessons.run, ids),
    removeItem,
  };
}

function CourseContent({ data, readOnly, onChanged }: { data: CourseAdminData; readOnly: boolean; onChanged: () => void }) {
  const [moduleTarget, setModuleTarget] = useState<ModuleTarget | null>(null);
  const [lessonTarget, setLessonTarget] = useState<LessonTarget | null>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const actions = useContentActions(onChanged);
  const moduleIds = data.modules.map((module) => module.id);
  const lessonsOf = (moduleId: string) => data.lessons.filter((lesson) => lesson.moduleId === moduleId);
  // A aula aberta acompanha a lista recarregada (material novo aparece na hora).
  const openLesson: LessonTarget | null =
    lessonTarget?.mode === "edit" ? { mode: "edit", lesson: data.lessons.find((lesson) => lesson.id === lessonTarget.lesson.id) ?? lessonTarget.lesson } : lessonTarget;

  const confirmRemoval = async () => {
    if (removal && (await actions.removeItem(removal))) setRemoval(null);
  };

  return (
    <div className="space-y-5">
      {readOnly ? (
        <ReadOnlyNotice />
      ) : (
        <Button onClick={() => setModuleTarget("new")} className="w-full sm:w-auto">
          <Plus aria-hidden className="size-4" /> Novo módulo
        </Button>
      )}
      {actions.error && <InlineError message={actions.error.message} />}

      {data.modules.length === 0 ? (
        <EmptyState
          title="O curso ainda está vazio"
          description="Comece criando um módulo (ex.: Comece por aqui). Depois coloque as aulas dentro dele, com o link do vídeo."
        />
      ) : (
        <ol className="grid gap-4 xl:grid-cols-2 xl:items-start">
          {data.modules.map((module, index) => (
            <ModuleCard
              key={module.id}
              module={module}
              index={index}
              total={data.modules.length}
              lessons={lessonsOf(module.id)}
              materials={data.materials}
              readOnly={readOnly}
              busy={actions.busy}
              onMoveModule={(direction) => void actions.reorderModules(movedIds(moduleIds, module.id, direction))}
              onEditModule={() => setModuleTarget(module)}
              onRemoveModule={() => setRemoval({ kind: "module", module })}
              onMoveLesson={(lessonId, direction) =>
                void actions.reorderLessons(
                  movedIds(
                    lessonsOf(module.id).map((lesson) => lesson.id),
                    lessonId,
                    direction,
                  ),
                )
              }
              onOpenLesson={(lesson) => setLessonTarget({ mode: "edit", lesson })}
              onNewLesson={() => setLessonTarget({ mode: "new", moduleId: module.id })}
              onRemoveLesson={(lesson) => setRemoval({ kind: "lesson", lesson })}
            />
          ))}
        </ol>
      )}

      <ModuleEditorDialog target={moduleTarget} onClose={() => setModuleTarget(null)} onSaved={onChanged} />
      <LessonEditorDialog
        target={openLesson}
        modules={data.modules}
        materials={data.materials}
        readOnly={readOnly}
        onClose={() => setLessonTarget(null)}
        onChanged={onChanged}
      />
      <ConfirmDialog
        open={removal !== null}
        title={removal?.kind === "module" ? `Apagar o módulo ${removal.module.title}?` : `Apagar a aula ${removal?.lesson.title ?? ""}?`}
        description={
          <>
            {removal?.kind === "module"
              ? "As aulas, os materiais e o progresso dos alunos nelas vão junto. Não dá para desfazer."
              : "Os materiais e o progresso dos alunos nesta aula vão junto. Não dá para desfazer."}
            {actions.removeError && <span className="mt-2 block text-[#ff9a9a]">{actions.removeError.message}</span>}
          </>
        }
        confirmLabel="Apagar"
        pending={actions.removing}
        onConfirm={() => void confirmRemoval()}
        onClose={() => setRemoval(null)}
      />
    </div>
  );
}

/** Aba Conteúdo: módulos e aulas na ordem do aluno, com vídeo, liberação e materiais. */
export function ContentTab() {
  const readOnly = useReadOnly();
  const course = useCourseAdmin();
  if (course.status === "loading") return <LoadingBlock />;
  if (course.status === "error") return <ErrorState message={course.error.message} onRetry={course.reload} />;
  return <CourseContent data={course.data} readOnly={readOnly} onChanged={course.reload} />;
}
