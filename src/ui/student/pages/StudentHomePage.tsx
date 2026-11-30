import { Search, X } from "lucide-react";
import { useId, useState } from "react";
import {
  continueLessonOf,
  courseProgressOf,
  searchLessons,
  type StudentCourse,
} from "@/domain/course";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { useDocumentMeta } from "@/ui/hooks/useDocumentMeta";
import { AnnouncementBoard, ContinueCard, LessonItem, ModuleCard } from "../components/CourseParts";
import { ProgressBar, StudentSpinner } from "../components/StudentUi";
import { firstNameOf } from "../format";
import { useCourseSettings, useStudentCourse } from "../hooks";
import { useStudentMe } from "../session";

function Welcome({ course }: { course: StudentCourse }) {
  const settings = useCourseSettings();
  const me = useStudentMe();
  const progress = courseProgressOf(course);
  return (
    <section aria-labelledby="boas-vindas" className="rounded-3xl border border-line bg-gradient-to-b from-surface to-surface/40 p-5 sm:p-7">
      <p className="text-sm text-mist">Oi, {firstNameOf(me.name)}</p>
      <h1 id="boas-vindas" className="mt-1 font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
        {settings.welcomeTitle}
      </h1>
      {settings.welcomeMessage && <p className="mt-2 max-w-2xl text-sm leading-relaxed whitespace-pre-wrap text-fog">{settings.welcomeMessage}</p>}
      {progress.total > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-xs font-medium text-mist" aria-live="polite">
            {progress.done} de {progress.total} aulas assistidas
          </p>
          <ProgressBar percent={progress.percent} label={`Progresso no curso: ${progress.done} de ${progress.total} aulas`} />
        </div>
      )}
    </section>
  );
}

function ContinueSection({ course }: { course: StudentCourse }) {
  const lesson = continueLessonOf(course);
  if (!lesson) return null;
  const module = course.modules.find((item) => item.lessons.some((entry) => entry.id === lesson.id));
  return <ContinueCard lesson={lesson} moduleTitle={module?.title ?? ""} started={lesson.lastViewedAt !== null} />;
}

function SearchBox({ query, onChange }: { query: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div role="search" className="relative">
      <label htmlFor={id} className="sr-only">
        Buscar aulas
      </label>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-mist" />
      <input
        id={id}
        type="search"
        value={query}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Buscar aulas"
        autoComplete="off"
        className="h-12 w-full rounded-full border border-line-strong bg-ink pr-11 pl-11 text-base text-white placeholder:text-mist/70 focus:border-electric focus:outline-none sm:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {query && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Limpar a busca"
          className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-mist hover:text-white focus-visible:outline-2 focus-visible:outline-electric"
        >
          <X aria-hidden className="size-4" />
        </button>
      )}
    </div>
  );
}

function SearchResults({ course, query }: { course: StudentCourse; query: string }) {
  const results = searchLessons(course, query);
  return (
    <section aria-labelledby="resultados" className="rounded-3xl border border-line bg-surface/60 p-4 sm:p-6">
      <h2 id="resultados" className="px-1 font-display text-lg font-semibold text-white" aria-live="polite">
        {results.length === 0 ? "Nenhuma aula encontrada" : results.length === 1 ? "1 aula encontrada" : `${results.length} aulas encontradas`}
      </h2>
      {results.length === 0 ? (
        <p className="mt-2 px-1 text-sm text-mist">Tente outra palavra, como o nome do módulo ou um assunto da aula.</p>
      ) : (
        <ol className="mt-3 divide-y divide-line">
          {results.map(({ module, lesson }) => (
            <LessonItem key={lesson.id} lesson={lesson} context={module.title} />
          ))}
        </ol>
      )}
    </section>
  );
}

function CourseView({ course }: { course: StudentCourse }) {
  const [query, setQuery] = useState("");
  const hasLessons = course.modules.some((module) => module.lessons.length > 0);
  return (
    <div className="space-y-5">
      <Welcome course={course} />
      <ContinueSection course={course} />
      <AnnouncementBoard announcements={course.announcements} />
      {hasLessons && <SearchBox query={query} onChange={setQuery} />}
      {query.trim() ? (
        <SearchResults course={course} query={query} />
      ) : course.modules.length === 0 ? (
        <EmptyState title="As aulas estão chegando" description="A loja ainda está publicando o conteúdo. Volte daqui a pouco." />
      ) : (
        course.modules.map((module, index) => <ModuleCard key={module.id} module={module} index={index} />)
      )}
    </div>
  );
}

export default function StudentHomePage() {
  const settings = useCourseSettings();
  useDocumentMeta(settings.title);
  const course = useStudentCourse();
  if (course.status === "loading") return <StudentSpinner label="Carregando as aulas" />;
  if (course.status === "error") return <ErrorState message={course.error.message} onRetry={course.retry} />;
  return <CourseView course={course.data} />;
}
