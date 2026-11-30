import { motion } from "framer-motion";
import { useMemo } from "react";
import { studentStatsOf, visibleLessonIdsOf } from "@/domain/course";
import { fadeUp } from "@/ui/lib/motion";
import { Kpi } from "../components/Kpi";
import { BlockHeading } from "../dashboard/StatCard";
import { STUDENTS_PATH } from "../navigation";
import { useStudentsAdmin } from "./use-course-admin";

/** Bloco "Área do aluno" do Dashboard. Some enquanto não houver aluno: não ocupa espaço à toa. */
export function StudentsOverview({ linked }: { linked: boolean }) {
  const students = useStudentsAdmin();
  const data = students.status === "success" ? students.data : null;
  const stats = useMemo(() => (data ? studentStatsOf(data.students, data.progress, visibleLessonIdsOf(data.modules, data.lessons)) : null), [data]);
  if (!stats || stats.total === 0) return null;
  return (
    <motion.section variants={fadeUp} aria-labelledby="bloco-alunos">
      <BlockHeading id="bloco-alunos" title="Área do aluno" link={linked ? { to: STUDENTS_PATH, label: "Ver alunos" } : undefined} />
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Alunos ativos" value={String(stats.active)} hint={`de ${stats.total} no total`} />
        <Kpi label="Entraram na semana" value={String(stats.activeThisWeek)} />
        <Kpi label="Média de conclusão" value={`${stats.averagePercent}%`} />
        <Kpi label="Concluíram o curso" value={String(stats.completed)} />
      </dl>
    </motion.section>
  );
}
