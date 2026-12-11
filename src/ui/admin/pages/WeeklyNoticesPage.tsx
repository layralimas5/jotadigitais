import { CalendarClock, GraduationCap, PackagePlus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { listRestockAnnouncements } from "@/application/weekly-notice-use-cases";
import { brazilDayOf, restockDateLabel, type RestockAnnouncement } from "@/domain/weekly-notices";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { cn } from "@/ui/lib/cn";
import { LoadingBlock, PageHeader } from "../components/AdminUi";
import { useAdminQuery } from "../hooks";

const ANSWERED_AT = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: string | null }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-ink/60 px-3 py-2.5">
      <span className="text-electric">{icon}</span>
      <span className="min-w-0">
        <span className="block text-xs text-mist">{label}</span>
        <span className={cn("block text-sm font-semibold", value ? "text-white" : "text-mist")}>{restockDateLabel(value)}</span>
      </span>
    </div>
  );
}

function AnnouncementCard({ item, current }: { item: RestockAnnouncement; current: boolean }) {
  return (
    <li className="rounded-2xl border border-line bg-surface/60 p-4">
      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
        Semana de {restockDateLabel(item.weekStart)}
        {current && <span className="rounded-full border border-electric/30 bg-electric/[0.08] px-2 py-0.5 text-[0.68rem] text-electric-soft">Esta semana</span>}
        <span className="ml-auto text-xs font-normal text-mist">Respondido em {ANSWERED_AT.format(new Date(item.answeredAt))}</span>
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Fact icon={<PackagePlus aria-hidden className="size-4" />} label="Próxima remessa de contas" value={item.nextBatchOn} />
        <Fact icon={<GraduationCap aria-hidden className="size-4" />} label="Abertura do carrinho dos alunos" value={item.cartOpensOn} />
      </div>
      {item.note && <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-fog">{item.note}</p>}
    </li>
  );
}

/** Painel da desenvolvedora: o que o Jota respondeu no card da segunda (remessa de contas e carrinho dos alunos). */
export default function WeeklyNoticesPage() {
  const announcements = useAdminQuery(listRestockAnnouncements, "restock-announcements");
  const [{ weekStart }] = useState(() => brazilDayOf(new Date()));
  const data = announcements.status === "success" ? announcements.data : null;
  const answeredThisWeek = data?.some((item) => item.weekStart === weekStart) ?? false;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Avisos"
        description="Toda segunda o Jota recebe um card perguntando quando sai a próxima remessa de contas e quando abre o carrinho dos alunos. As respostas dele aparecem aqui."
      />
      {announcements.status === "loading" && <LoadingBlock />}
      {announcements.status === "error" && <ErrorState message={announcements.error.message} onRetry={announcements.reload} />}
      {data && !answeredThisWeek && (
        <p className="flex items-center gap-2 rounded-2xl border border-amber-300/25 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
          <CalendarClock aria-hidden className="size-4 shrink-0" />O Jota ainda não respondeu esta semana. O card aparece para ele de segunda a sexta até a resposta.
        </p>
      )}
      {data && data.length === 0 && <EmptyState title="Nenhuma resposta ainda" description="Quando o Jota responder o card da semana, a resposta aparece aqui e você recebe um aviso." />}
      {data && data.length > 0 && (
        <ul className="space-y-3">
          {data.map((item) => (
            <AnnouncementCard key={item.id} item={item} current={item.weekStart === weekStart} />
          ))}
        </ul>
      )}
    </div>
  );
}
