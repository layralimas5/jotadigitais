import { PageHeader } from "../components/AdminUi";
import { ContentTab } from "../students/ContentTab";
import { CourseMuralTab } from "../students/CourseMuralTab";
import { CourseSettingsTab } from "../students/CourseSettingsTab";
import { StudentsListTab } from "../students/StudentsListTab";
import { StudentsTabBar, useStudentsTab, type StudentsTab } from "../students/StudentsTabs";

const TAB_DESCRIPTION: Record<StudentsTab, string> = {
  alunos: "Quem tem acesso à área do aluno, até quando e quanto já assistiu.",
  conteudo: "Módulos e aulas do curso, na ordem em que o aluno vê.",
  mural: "Recados que aparecem na tela inicial de todo aluno.",
  configuracoes: "Nome da área do aluno, boas-vindas e prazo padrão de acesso.",
};

/** Área do aluno: alunos, conteúdo do curso, mural e configurações, cada um numa aba. */
export default function StudentsAreaPage() {
  const [tab, setTab] = useStudentsTab();
  return (
    <div className="space-y-6">
      <PageHeader title="Alunos" description={TAB_DESCRIPTION[tab]} />
      <StudentsTabBar tab={tab} onChange={setTab} />
      {tab === "alunos" && <StudentsListTab />}
      {tab === "conteudo" && <ContentTab />}
      {tab === "mural" && <CourseMuralTab />}
      {tab === "configuracoes" && <CourseSettingsTab />}
    </div>
  );
}
