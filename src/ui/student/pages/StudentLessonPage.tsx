import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Circle, Clock, ExternalLink, FileText, Link2, Lock } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { isLessonReleased, neighborLessonsOf, type StudentCourse, type StudentLesson, type StudentLessonSummary, type StudentMaterial } from "@/domain/course";
import { Button, ButtonLink } from "@/ui/components/Button";
import { ErrorState } from "@/ui/components/StateViews";
import { useDocumentMeta } from "@/ui/hooks/useDocumentMeta";
import { cn } from "@/ui/lib/cn";
import { FormAlert, PreviewHint, StudentSpinner } from "../components/StudentUi";
import { VideoPlayer } from "@/ui/components/VideoPlayer";
import { formatDay, formatDuration } from "../format";
import { useStudentAction, useStudentCourse, useStudentLesson } from "../hooks";
import { useStudentPaths, useStudentPortal, useStudentPreview } from "../session";

type OpenLesson = Extract<StudentLesson, { locked: false }>;

function BackToCourse() {
  const paths = useStudentPaths();
  return (
    <Link to={paths.home} className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-mist hover:text-white focus-visible:outline-2 focus-visible:outline-electric">
      <ArrowLeft aria-hidden className="size-4" /> Voltar para as aulas
    </Link>
  );
}

function MaterialList({ materials }: { materials: readonly StudentMaterial[] }) {
  if (!materials.length) return null;
  return (
    <section aria-labelledby="materiais" className="rounded-3xl border border-line bg-surface/60 p-5 sm:p-6">
      <h2 id="materiais" className="font-display text-lg font-semibold text-white">
        Materiais
      </h2>
      <ul className="mt-3 space-y-2">
        {materials.map((material) => (
          <li key={material.id}>
            <a
              href={material.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 rounded-2xl border border-line bg-ink/40 px-4 py-3 transition-colors hover:border-white/20 focus-visible:outline-2 focus-visible:outline-electric"
            >
              {material.kind === "file" ? <FileText aria-hidden className="size-5 shrink-0 text-electric" /> : <Link2 aria-hidden className="size-5 shrink-0 text-electric" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-white">{material.title}</span>
                <span className="text-xs text-mist">{material.kind === "file" ? "PDF" : "Link"}</span>
              </span>
              <ExternalLink aria-hidden className="size-4 shrink-0 text-mist group-hover:text-white" />
              <span className="sr-only">(abre em outra aba)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Na visualização: mostra se o aluno já assistiu, sem botão que grave em nome dele. */
function CompletionPreview({ completedAt }: { completedAt: string | null }) {
  return (
    <div className="space-y-2">
      <Button variant={completedAt ? "secondary" : "primary"} size="lg" className="w-full sm:w-auto" disabled aria-describedby="completion-preview-hint">
        {completedAt ? <CheckCircle2 aria-hidden className="size-5 text-emerald-400" /> : <Circle aria-hidden className="size-5" />}
        {completedAt ? "Assistida" : "Marcar como assistida"}
      </Button>
      <div id="completion-preview-hint">
        <PreviewHint>Só leitura: marcar a aula como assistida fica com o aluno.</PreviewHint>
      </div>
    </div>
  );
}

/** "Marcar como assistida": muda na hora e avisa o leitor de tela. */
function CompletionToggle({ lesson, onChanged }: { lesson: OpenLesson; onChanged: () => void }) {
  const portal = useStudentPortal();
  const [completedAt, setCompletedAt] = useState(lesson.completedAt);
  const [announcement, setAnnouncement] = useState("");
  const mark = useStudentAction(async (completed: boolean) => {
    const saved = await portal.markLesson(lesson.id, completed);
    setCompletedAt(saved);
    setAnnouncement(saved ? "Aula marcada como assistida." : "Aula desmarcada.");
    onChanged();
  }, "Não foi possível salvar agora. Tente de novo.");
  const done = completedAt !== null;
  return (
    <div className="space-y-2">
      <Button
        variant={done ? "secondary" : "primary"}
        size="lg"
        className="w-full sm:w-auto"
        aria-pressed={done}
        disabled={mark.pending}
        onClick={() => void mark.run(!done)}
      >
        {done ? <CheckCircle2 aria-hidden className="size-5 text-emerald-400" /> : <Circle aria-hidden className="size-5" />}
        {mark.pending ? "Salvando…" : done ? "Assistida (desmarcar)" : "Marcar como assistida"}
      </Button>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {mark.error && <FormAlert>{mark.error}</FormAlert>}
    </div>
  );
}

function NeighborLink({ lesson, direction }: { lesson: StudentLessonSummary | null; direction: "previous" | "next" }) {
  const paths = useStudentPaths();
  const previous = direction === "previous";
  const Icon = previous ? ChevronLeft : ChevronRight;
  const label = previous ? "Aula anterior" : "Próxima aula";
  const base = "flex min-w-0 flex-1 items-center gap-3 rounded-2xl border p-4";
  if (!lesson) return <div className="hidden flex-1 sm:block" aria-hidden />;
  if (!isLessonReleased(lesson)) {
    return (
      <div className={cn(base, "border-line opacity-70", !previous && "justify-end text-right")}>
        <Lock aria-hidden className="size-4 shrink-0 text-mist" />
        <span className="min-w-0">
          <span className="block text-xs text-mist">{label}</span>
          <span className="block truncate text-sm text-fog">Libera em {formatDay(lesson.releaseAt ?? "")}</span>
        </span>
      </div>
    );
  }
  return (
    <Link
      to={paths.lesson(lesson.id)}
      className={cn(base, "border-line bg-surface/60 transition-colors hover:border-white/20 focus-visible:outline-2 focus-visible:outline-electric", !previous && "flex-row-reverse text-right")}
    >
      <Icon aria-hidden className="size-5 shrink-0 text-electric" />
      <span className="min-w-0">
        <span className="block text-xs text-mist">{label}</span>
        <span className="block truncate text-sm font-medium text-white">{lesson.title}</span>
      </span>
    </Link>
  );
}

function LessonNavigation({ course, lessonId }: { course: StudentCourse; lessonId: string }) {
  const { previous, next } = neighborLessonsOf(course, lessonId);
  if (!previous && !next) return null;
  return (
    <nav aria-label="Outras aulas" className="flex flex-col gap-3 sm:flex-row">
      <NeighborLink lesson={previous} direction="previous" />
      <NeighborLink lesson={next} direction="next" />
    </nav>
  );
}

function LockedLesson({ releaseAt }: { releaseAt: string }) {
  const paths = useStudentPaths();
  return (
    <div className="space-y-5">
      <BackToCourse />
      <section className="rounded-3xl border border-line bg-surface/60 p-8 text-center">
        <Lock aria-hidden className="mx-auto size-8 text-mist" />
        <h1 className="mt-4 font-display text-xl font-semibold text-white">Esta aula ainda não foi liberada</h1>
        <p className="mt-2 text-sm text-mist">Ela libera em {formatDay(releaseAt)}. Enquanto isso, siga com as outras aulas.</p>
        <ButtonLink to={paths.home} variant="secondary" className="mt-6">
          Ver as aulas liberadas
        </ButtonLink>
      </section>
    </div>
  );
}

function LessonView({ lesson, course, onChanged }: { lesson: OpenLesson; course: StudentCourse | null; onChanged: () => void }) {
  useDocumentMeta(lesson.title);
  const preview = useStudentPreview();
  const module = course?.modules.find((item) => item.id === lesson.moduleId);
  return (
    <article className="space-y-6">
      <BackToCourse />
      <VideoPlayer url={lesson.videoUrl} title={lesson.title} />
      <header className="space-y-2">
        {module && <p className="text-xs font-semibold tracking-[0.16em] text-electric uppercase">{module.title}</p>}
        <h1 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">{lesson.title}</h1>
        {lesson.durationMinutes && (
          <p className="inline-flex items-center gap-1.5 text-sm text-mist">
            <Clock aria-hidden className="size-4" /> {formatDuration(lesson.durationMinutes)}
          </p>
        )}
      </header>
      {preview ? <CompletionPreview completedAt={lesson.completedAt} /> : <CompletionToggle key={lesson.id} lesson={lesson} onChanged={onChanged} />}
      {lesson.description && <p className="text-[0.95rem] leading-relaxed break-words whitespace-pre-wrap text-fog">{lesson.description}</p>}
      <MaterialList materials={lesson.materials} />
      {course && <LessonNavigation course={course} lessonId={lesson.id} />}
    </article>
  );
}

export default function StudentLessonPage() {
  const { id = "" } = useParams();
  const lesson = useStudentLesson(id);
  const course = useStudentCourse();
  if (lesson.status === "loading") return <StudentSpinner label="Abrindo a aula" />;
  if (lesson.status === "error") {
    return (
      <div className="space-y-5">
        <BackToCourse />
        <ErrorState message={lesson.error.message} onRetry={lesson.retry} />
      </div>
    );
  }
  if (lesson.data.locked) return <LockedLesson releaseAt={lesson.data.releaseAt} />;
  return <LessonView lesson={lesson.data} course={course.status === "success" ? course.data : null} onChanged={course.retry} />;
}
