import { Download, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import type { StudentsAdminData } from "@/application/course-use-cases";
import { studentAccessOf, studentPercentOf, studentStatsOf, visibleLessonIdsOf, type Student, type StudentAccess } from "@/domain/course";
import { Button } from "@/ui/components/Button";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { LoadingBlock } from "../components/AdminUi";
import { FilterChips } from "../components/FilterChips";
import { Kpi } from "../components/Kpi";
import { Modal } from "../components/Modal";
import { SearchInput } from "../components/SearchInput";
import { CredentialsCard, type IssuedCredentials } from "./CredentialsCard";
import { GrantStudentForm } from "./GrantStudentForm";
import { StudentActionsDialog } from "./StudentActionsDialog";
import { StudentCard } from "./StudentCard";
import { exportStudentsCsv } from "./students-export";
import { ReadOnlyNotice } from "./StudentsUi";
import { useReadOnly, useStudentsAdmin } from "./use-course-admin";

type AccessFilter = "all" | StudentAccess;

const FILTER_LABEL: Record<AccessFilter, string> = { all: "Todos", active: "Ativos", blocked: "Bloqueados", expired: "Vencidos" };

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

function matches(student: Student, query: string): boolean {
  const needle = normalize(query.trim());
  if (!needle) return true;
  const digits = needle.replace(/\D/g, "");
  return normalize(student.name).includes(needle) || student.email.toLowerCase().includes(needle) || (digits.length >= 3 && (student.whatsapp ?? "").includes(digits));
}

/** Filtro, busca e percentual de cada aluno, calculados uma vez por carga. */
function useStudentList(data: StudentsAdminData, filter: AccessFilter, query: string) {
  return useMemo(() => {
    const visible = visibleLessonIdsOf(data.modules, data.lessons);
    const percentOf = (userId: string) => studentPercentOf(userId, data.progress, visible);
    const counts: Record<AccessFilter, number> = { all: data.students.length, active: 0, blocked: 0, expired: 0 };
    for (const student of data.students) counts[studentAccessOf(student)] += 1;
    const shown = data.students.filter((student) => (filter === "all" || studentAccessOf(student) === filter) && matches(student, query));
    return { visible, percentOf, counts, shown, stats: studentStatsOf(data.students, data.progress, visible) };
  }, [data, filter, query]);
}

function StudentsBoard({ data, readOnly, onReload }: { data: StudentsAdminData; readOnly: boolean; onReload: () => void }) {
  const [filter, setFilter] = useState<AccessFilter>("all");
  const [query, setQuery] = useState("");
  const [granting, setGranting] = useState(false);
  const [credentials, setCredentials] = useState<IssuedCredentials | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const { visible, percentOf, counts, shown, stats } = useStudentList(data, filter, query);
  const open = data.students.find((student) => student.userId === openId) ?? null;

  const showCredentials = (issued: IssuedCredentials) => {
    setGranting(false);
    setOpenId(null);
    setCredentials(issued);
    onReload();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-5">
      {readOnly && <ReadOnlyNotice />}
      {credentials && <CredentialsCard credentials={credentials} courseTitle={data.settings.title} onClose={() => setCredentials(null)} />}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Alunos ativos" value={String(stats.active)} hint={`de ${stats.total} no total`} />
        <Kpi label="Entraram na semana" value={String(stats.activeThisWeek)} />
        <Kpi label="Média de conclusão" value={`${stats.averagePercent}%`} />
        <Kpi label="Concluíram o curso" value={String(stats.completed)} />
      </dl>

      <div className="flex flex-col gap-2 sm:flex-row">
        {!readOnly && (
          <Button onClick={() => setGranting(true)} className="w-full sm:w-auto">
            <UserPlus aria-hidden className="size-4" /> Liberar aluno
          </Button>
        )}
        <Button variant="secondary" disabled={data.students.length === 0} onClick={() => exportStudentsCsv(data.students, data.progress, visible)} className="w-full sm:w-auto">
          <Download aria-hidden className="size-4" /> Exportar planilha
        </Button>
      </div>

      {data.students.length === 0 ? (
        <EmptyState
          title="Nenhum aluno ainda"
          description="Toque em Liberar aluno: o sistema cria o login com uma senha provisória e você manda pelo WhatsApp."
        />
      ) : (
        <>
          <SearchInput label="Buscar aluno" placeholder="Nome, e-mail ou WhatsApp" value={query} onChange={setQuery} />
          <FilterChips
            label="Situação do acesso"
            value={filter}
            options={(Object.keys(FILTER_LABEL) as AccessFilter[]).map((value) => ({ value, label: FILTER_LABEL[value], count: counts[value] }))}
            onChange={setFilter}
          />
          {shown.length === 0 ? (
            <p className="rounded-3xl border border-line bg-surface/60 p-6 text-center text-sm text-mist">Nenhum aluno com esse filtro.</p>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {shown.map((student) => (
                <StudentCard key={student.userId} student={student} percent={percentOf(student.userId)} onOpen={() => setOpenId(student.userId)} />
              ))}
            </ul>
          )}
        </>
      )}

      <Modal open={granting} title="Liberar aluno" description="O acesso vale na hora. Depois é só mandar o login pelo WhatsApp." onClose={() => setGranting(false)}>
        <GrantStudentForm defaultAccessDays={data.settings.defaultAccessDays} onGranted={showCredentials} onCancel={() => setGranting(false)} />
      </Modal>
      <StudentActionsDialog
        student={open}
        percent={open ? percentOf(open.userId) : 0}
        readOnly={readOnly}
        onClose={() => setOpenId(null)}
        onChanged={onReload}
        onCredentials={showCredentials}
      />
    </div>
  );
}

/** Aba Alunos: quem tem acesso, até quando, quanto assistiu, e o botão para liberar um aluno novo. */
export function StudentsListTab() {
  const readOnly = useReadOnly();
  const students = useStudentsAdmin();
  if (students.status === "loading") return <LoadingBlock />;
  if (students.status === "error") return <ErrorState message={students.error.message} onRetry={students.reload} />;
  return <StudentsBoard data={students.data} readOnly={readOnly} onReload={students.reload} />;
}
