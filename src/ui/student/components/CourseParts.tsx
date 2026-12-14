import { CheckCircle2, ChevronRight, Circle, Clock, Lock, Megaphone, Paperclip, Pin, PlayCircle } from "lucide-react";
import { Link } from "react-router-dom";
import {
  isLessonNew,
  isLessonReleased,
  progressOf,
  type CourseAnnouncement,
  type StudentLessonSummary,
  type StudentModule,
} from "@/domain/course";
import { cn } from "@/ui/lib/cn";
import { formatDay, formatDuration, formatShortDay } from "../format";
import { useStudentPaths } from "../session";
import { NewBadge, ProgressBar } from "./StudentUi";

function LessonMeta({ lesson }: { lesson: StudentLessonSummary }) {
  if (!lesson.durationMinutes && !lesson.materialCount) return null;
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-mist">
      {lesson.durationMinutes && (
        <span className="inline-flex items-center gap-1">
          <Clock aria-hidden className="size-3" /> {formatDuration(lesson.durationMinutes)}
        </span>
      )}
      {lesson.materialCount > 0 && (
        <span className="inline-flex items-center gap-1">
          <Paperclip aria-hidden className="size-3" /> {lesson.materialCount === 1 ? "1 material" : `${lesson.materialCount} materiais`}
        </span>
      )}
    </span>
  );
}

/** Uma aula na lista: concluída, nova, trancada (com a data) ou para assistir. */
export function LessonItem({ lesson, context }: { lesson: StudentLessonSummary; context?: string }) {
  const paths = useStudentPaths();
  const released = isLessonReleased(lesson);
  const icon = !released ? (
    <Lock aria-hidden className="size-5 text-mist" />
  ) : lesson.completedAt ? (
    <CheckCircle2 aria-hidden className="size-5 text-emerald-400" />
  ) : (
    <Circle aria-hidden className="size-5 text-mist" />
  );
  const body = (
    <>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span className="min-w-0 flex-1">
        {context && <span className="block text-[0.7rem] font-medium tracking-wide text-mist uppercase">{context}</span>}
        <span className="flex flex-wrap items-center gap-2">
          <span className={cn("font-medium", released ? "text-white" : "text-fog")}>{lesson.title}</span>
          {isLessonNew(lesson) && <NewBadge />}
        </span>
        {released ? (
          <LessonMeta lesson={lesson} />
        ) : (
          <span className="mt-0.5 block text-xs text-mist">Libera em {formatDay(lesson.releaseAt ?? "")}</span>
        )}
        <span className="sr-only">{!released ? "Aula trancada." : lesson.completedAt ? "Aula assistida." : "Aula não assistida."}</span>
      </span>
      {released && <ChevronRight aria-hidden className="mt-0.5 size-4 shrink-0 text-mist transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />}
    </>
  );
  if (!released) {
    return <li className="flex items-start gap-3 rounded-2xl px-3 py-3 opacity-70">{body}</li>;
  }
  return (
    <li>
      <Link
        to={paths.lesson(lesson.id)}
        className="group flex items-start gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:outline-electric"
      >
        {body}
      </Link>
    </li>
  );
}

/** Módulo com o progresso dele e as aulas. */
export function ModuleCard({ module, index }: { module: StudentModule; index: number }) {
  const progress = progressOf(module.lessons);
  const headingId = `modulo-${module.id}`;
  return (
    <section aria-labelledby={headingId} className="rounded-3xl border border-line bg-surface/60 p-4 sm:p-6">
      <header className="px-1">
        <p className="text-xs font-semibold tracking-[0.16em] text-electric uppercase">Módulo {index + 1}</p>
        <h2 id={headingId} className="mt-1 font-display text-lg font-semibold text-white">
          {module.title}
        </h2>
        {module.description && <p className="mt-1 text-sm text-mist">{module.description}</p>}
        {progress.total > 0 && (
          <ProgressBar
            className="mt-4"
            percent={progress.percent}
            label={`Progresso do módulo ${module.title}: ${progress.done} de ${progress.total} aulas`}
          />
        )}
      </header>
      {module.lessons.length ? (
        <ol className="mt-3 divide-y divide-line">
          {module.lessons.map((lesson) => (
            <LessonItem key={lesson.id} lesson={lesson} />
          ))}
        </ol>
      ) : (
        <p className="mt-4 px-1 text-sm text-mist">As aulas deste módulo chegam em breve.</p>
      )}
    </section>
  );
}

/** "Continuar de onde parou": a aula para abrir agora. */
export function ContinueCard({ lesson, moduleTitle, started }: { lesson: StudentLessonSummary; moduleTitle: string; started: boolean }) {
  const paths = useStudentPaths();
  return (
    <Link
      to={paths.lesson(lesson.id)}
      className="group flex items-center gap-4 rounded-3xl border border-electric/30 bg-gradient-to-br from-electric/[0.14] to-electric/[0.03] p-5 transition-colors hover:border-electric/60 focus-visible:outline-2 focus-visible:outline-electric"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-electric text-ink">
        <PlayCircle aria-hidden className="size-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold tracking-[0.14em] text-electric uppercase">{started ? "Continuar de onde parou" : "Próxima aula"}</span>
        <span className="mt-1 block truncate font-display font-semibold text-white">{lesson.title}</span>
        <span className="block truncate text-xs text-mist">{moduleTitle}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-electric transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
    </Link>
  );
}

/** Mural de comunicados: fixados primeiro. */
export function AnnouncementBoard({ announcements }: { announcements: readonly CourseAnnouncement[] }) {
  if (!announcements.length) return null;
  return (
    <section aria-labelledby="mural" className="rounded-3xl border border-line bg-surface/60 p-5 sm:p-6">
      <h2 id="mural" className="flex items-center gap-2 font-display text-lg font-semibold text-white">
        <Megaphone aria-hidden className="size-5 text-electric" /> Mural
      </h2>
      <ul className="mt-4 space-y-3">
        {announcements.map((item) => (
          <li key={item.id} className={cn("rounded-2xl border p-4", item.pinned ? "border-electric/30 bg-electric/[0.06]" : "border-line bg-ink/40")}>
            <p className="flex flex-wrap items-center gap-2">
              {item.pinned && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-electric">
                  <Pin aria-hidden className="size-3" /> Fixado
                </span>
              )}
              <span className="font-semibold text-white">{item.title}</span>
              <time dateTime={item.createdAt} className="text-xs text-mist">
                {formatShortDay(item.createdAt)}
              </time>
            </p>
            <p className="mt-1.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-fog">{item.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
