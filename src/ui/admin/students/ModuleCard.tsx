import { ArrowDown, ArrowUp, CalendarClock, EyeOff, FileText, Pencil, PlayCircle, Plus, Sparkles, Trash2 } from "lucide-react";
import type { CourseLesson, CourseMaterial, CourseModule } from "@/domain/course";
import { Button } from "@/ui/components/Button";
import { formatDate } from "../lib/dates";
import { Badge, IconButton } from "./StudentsUi";

interface MoveProps {
  /** Nome que vai no rótulo dos botões de subir e descer. */
  name: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: -1 | 1) => void;
  disabled: boolean;
}

/** Setas de subir e descer: reordenar sem arrastar, funciona com toque e teclado. */
function MoveButtons({ name, canMoveUp, canMoveDown, onMove, disabled }: MoveProps) {
  return (
    <>
      <IconButton icon={ArrowUp} label={`Subir ${name}`} disabled={disabled || !canMoveUp} onClick={() => onMove(-1)} />
      <IconButton icon={ArrowDown} label={`Descer ${name}`} disabled={disabled || !canMoveDown} onClick={() => onMove(1)} />
    </>
  );
}

function LessonBadges({ lesson, materialCount }: { lesson: CourseLesson; materialCount: number }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {lesson.hidden && (
        <Badge>
          <EyeOff aria-hidden className="size-3" /> Escondida
        </Badge>
      )}
      {lesson.isSample && (
        <Badge tone="electric">
          <Sparkles aria-hidden className="size-3" /> Amostra
        </Badge>
      )}
      {lesson.releaseAt && (
        <Badge tone="warning">
          <CalendarClock aria-hidden className="size-3" /> Libera em {formatDate(lesson.releaseAt)}
        </Badge>
      )}
      {lesson.releaseAfterDays && (
        <Badge tone="warning">
          <CalendarClock aria-hidden className="size-3" /> Libera {lesson.releaseAfterDays} {lesson.releaseAfterDays === 1 ? "dia" : "dias"} depois
        </Badge>
      )}
      {!lesson.videoUrl && <Badge tone="danger">Sem vídeo</Badge>}
      {materialCount > 0 && (
        <Badge>
          <FileText aria-hidden className="size-3" /> {materialCount} {materialCount === 1 ? "material" : "materiais"}
        </Badge>
      )}
    </span>
  );
}

interface ModuleCardProps {
  module: CourseModule;
  index: number;
  total: number;
  lessons: readonly CourseLesson[];
  materials: readonly CourseMaterial[];
  readOnly: boolean;
  busy: boolean;
  onMoveModule: (direction: -1 | 1) => void;
  onEditModule: () => void;
  onRemoveModule: () => void;
  onMoveLesson: (lessonId: string, direction: -1 | 1) => void;
  onOpenLesson: (lesson: CourseLesson) => void;
  onNewLesson: () => void;
  onRemoveLesson: (lesson: CourseLesson) => void;
}

/** Um módulo com as aulas dele, na ordem em que o aluno vê. */
export function ModuleCard(props: ModuleCardProps) {
  const { module, index, total, lessons, materials, readOnly, busy } = props;
  return (
    <li className="rounded-3xl border border-line bg-surface/60 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-electric/15 text-sm font-semibold text-electric-soft tabular-nums">{index + 1}</span>
        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-center gap-2 font-semibold text-white">
            <span className="break-words">{module.title}</span>
            {module.hidden && (
              <Badge>
                <EyeOff aria-hidden className="size-3" /> Escondido
              </Badge>
            )}
          </h3>
          {module.description && <p className="mt-0.5 text-sm text-mist">{module.description}</p>}
          <p className="mt-1 text-xs text-mist">
            {lessons.length} {lessons.length === 1 ? "aula" : "aulas"}
          </p>
        </div>
      </div>
      {!readOnly && (
        <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-line pt-3">
          <MoveButtons name={`o módulo ${module.title}`} canMoveUp={index > 0} canMoveDown={index < total - 1} onMove={props.onMoveModule} disabled={busy} />
          <IconButton icon={Pencil} label={`Editar o módulo ${module.title}`} onClick={props.onEditModule} />
          <IconButton icon={Trash2} tone="danger" label={`Apagar o módulo ${module.title}`} onClick={props.onRemoveModule} />
        </div>
      )}

      {lessons.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-line-strong px-4 py-5 text-center text-sm text-mist">Nenhuma aula neste módulo ainda.</p>
      ) : (
        <ol className="mt-4 grid gap-2">
          {lessons.map((lesson, lessonIndex) => (
            <li key={lesson.id} className="rounded-2xl border border-line-strong bg-ink p-3">
              <div className="flex items-start gap-2">
                <PlayCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-mist" />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => props.onOpenLesson(lesson)}
                    className="text-left text-sm font-medium break-words text-white hover:text-electric-soft focus-visible:outline-2 focus-visible:outline-electric"
                  >
                    {lessonIndex + 1}. {lesson.title}
                  </button>
                  <p className="mt-0.5 text-xs text-mist">{lesson.durationMinutes ? `${lesson.durationMinutes} min` : "Duração não informada"}</p>
                  <div className="mt-2">
                    <LessonBadges lesson={lesson} materialCount={materials.filter((material) => material.lessonId === lesson.id).length} />
                  </div>
                </div>
              </div>
              {!readOnly && (
                <div className="mt-2 flex flex-wrap items-center justify-end gap-1">
                  <MoveButtons
                    name={`a aula ${lesson.title}`}
                    canMoveUp={lessonIndex > 0}
                    canMoveDown={lessonIndex < lessons.length - 1}
                    onMove={(direction) => props.onMoveLesson(lesson.id, direction)}
                    disabled={busy}
                  />
                  <IconButton icon={Pencil} label={`Editar a aula ${lesson.title}`} onClick={() => props.onOpenLesson(lesson)} />
                  <IconButton icon={Trash2} tone="danger" label={`Apagar a aula ${lesson.title}`} onClick={() => props.onRemoveLesson(lesson)} />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {!readOnly && (
        <Button variant="secondary" onClick={props.onNewLesson} className="mt-3 w-full sm:w-auto">
          <Plus aria-hidden className="size-4" /> Nova aula
        </Button>
      )}
    </li>
  );
}
