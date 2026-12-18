import { LogIn, PlayCircle } from "lucide-react";
import { ButtonLink } from "@/ui/components/Button";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { useDocumentMeta } from "@/ui/hooks/useDocumentMeta";
import { StudentPublicShell, StudentSpinner } from "../components/StudentUi";
import { VideoPlayer } from "@/ui/components/VideoPlayer";
import { formatDuration } from "../format";
import { useCourseSamples, useCourseSettings } from "../hooks";
import { STUDENT_LOGIN_PATH } from "../session";

/** Aulas de amostra, abertas para quem ainda não é aluno. */
export default function StudentSamplesPage() {
  const settings = useCourseSettings();
  useDocumentMeta(`Aulas grátis da ${settings.title}`);
  const samples = useCourseSamples();

  return (
    <StudentPublicShell wide>
      <header className="mt-8 text-center">
        <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-electric uppercase">
          <PlayCircle aria-hidden className="size-4" /> Aulas grátis
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-white sm:text-3xl">Assista antes de entrar</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-mist">Uma amostra do que tem na {settings.title}. O resto das aulas fica liberado para quem é aluno.</p>
      </header>

      <div className="mt-8 space-y-6">
        {samples.status === "loading" && <StudentSpinner label="Carregando as aulas" />}
        {samples.status === "error" && <ErrorState message={samples.error.message} onRetry={samples.retry} />}
        {samples.status === "success" && samples.data.length === 0 && (
          <EmptyState title="Nenhuma aula grátis agora" description="A loja ainda não abriu aulas de amostra. Se você já é aluno, entre para assistir tudo." />
        )}
        {samples.status === "success" &&
          samples.data.map((sample) => (
            <article key={sample.id} aria-labelledby={`amostra-${sample.id}`} className="rounded-3xl border border-line bg-surface/70 p-4 sm:p-6">
              <VideoPlayer url={sample.videoUrl} title={sample.title} />
              <p className="mt-4 text-xs font-semibold tracking-wide text-mist uppercase">{sample.moduleTitle}</p>
              <h2 id={`amostra-${sample.id}`} className="mt-1 font-display text-lg font-semibold text-white">
                {sample.title}
              </h2>
              {sample.durationMinutes && <p className="mt-0.5 text-xs text-mist">{formatDuration(sample.durationMinutes)}</p>}
              {sample.description && <p className="mt-3 text-sm leading-relaxed whitespace-pre-wrap text-fog">{sample.description}</p>}
            </article>
          ))}
      </div>

      <div className="mt-8 flex justify-center">
        <ButtonLink to={STUDENT_LOGIN_PATH} size="lg">
          <LogIn aria-hidden className="size-4" /> Já sou aluno, quero entrar
        </ButtonLink>
      </div>
    </StudentPublicShell>
  );
}
