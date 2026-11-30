import { ChevronRight } from "lucide-react";
import { STUDENT_ACCESS_LABEL, studentAccessOf, type Student, type StudentAccess } from "@/domain/course";
import { PersonAvatar } from "../components/PersonAvatar";
import { formatDate, formatRelative } from "../lib/dates";
import { formatPhone } from "../lib/whatsapp";
import { Badge, type BadgeTone } from "./StudentsUi";

export const ACCESS_TONE: Record<StudentAccess, BadgeTone> = { active: "positive", blocked: "danger", expired: "warning" };

/** Uma linha da lista: toca para abrir as ações do aluno. */
export function StudentCard({ student, percent, onOpen }: { student: Student; percent: number; onOpen: () => void }) {
  const access = studentAccessOf(student);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Abrir ${student.name}`}
        className="flex w-full items-center gap-3 rounded-3xl border border-line bg-surface/60 p-4 text-left transition-colors hover:border-white/20 hover:bg-white/[0.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric"
      >
        <PersonAvatar name={student.name} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="truncate font-semibold text-white">{student.name}</span>
            <Badge tone={ACCESS_TONE[access]}>{STUDENT_ACCESS_LABEL[access]}</Badge>
          </p>
          <p className="truncate text-xs text-mist">
            {student.email}
            {student.whatsapp && ` · ${formatPhone(student.whatsapp)}`}
          </p>
          <p className="mt-1 text-xs text-mist">
            {student.accessUntil ? `Até ${formatDate(student.accessUntil)}` : "Vitalício"} ·{" "}
            {student.lastSeenAt ? `entrou ${formatRelative(student.lastSeenAt)}` : "nunca entrou"}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <div
              role="progressbar"
              aria-label={`Progresso de ${student.name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.08]"
            >
              <div className="h-full rounded-full bg-electric" style={{ width: `${percent}%` }} />
            </div>
            <span className="w-10 text-right text-xs text-fog tabular-nums">{percent}%</span>
          </div>
        </div>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-mist" />
      </button>
    </li>
  );
}
