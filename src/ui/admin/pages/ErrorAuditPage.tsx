import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { listErrorEventsSince } from "@/application/error-audit-use-cases";
import { ERROR_SOURCE_LABEL, brazilDateOf, dailyErrorCounts, groupErrors, type ErrorGroup, type ErrorSource } from "@/domain/error-audit";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { cn } from "@/ui/lib/cn";
import { LoadingBlock, PageHeader } from "../components/AdminUi";
import { FilterChips, type FilterChipOption } from "../components/FilterChips";
import { Kpi } from "../components/Kpi";
import { Pagination } from "../components/Pagination";
import { useAdminQuery } from "../hooks";
import type { Noun } from "../lib/use-bulk-delete";
import { usePagination } from "../lib/use-pagination";
import { auditSeenAt, markAuditSeen } from "../audit/audit-seen";

type Period = "1" | "7" | "30";
type SourceFilter = "all" | ErrorSource;

const PERIOD_OPTIONS: readonly FilterChipOption<Period>[] = [
  { value: "1", label: "Hoje" },
  { value: "7", label: "7 dias" },
  { value: "30", label: "30 dias" },
];

const CHART_DAYS = 14;
const DAY_MS = 86_400_000;
const GROUP_NOUN: Noun = { one: "tipo de erro", many: "tipos de erro", feminine: false };

const WHEN = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const when = (iso: string) => WHEN.format(new Date(iso));
const dayLabel = (isoDate: string) => `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;

/** Começo do período no horário de Brasília: "Hoje" é desde a meia-noite. Sempre cobre os 14 dias do gráfico. */
function sinceOf(days: number, now: Date): string {
  const today = Date.parse(`${brazilDateOf(now)}T03:00:00Z`);
  return new Date(today - (Math.max(days, CHART_DAYS) - 1) * DAY_MS).toISOString();
}

const SOURCE_TONE: Record<ErrorSource, string> = {
  site: "border-sky-300/30 bg-sky-300/[0.08] text-sky-200",
  panel: "border-violet-300/30 bg-violet-300/[0.08] text-violet-200",
  server: "border-amber-300/30 bg-amber-300/[0.08] text-amber-200",
};

function DailyChart({ days }: { days: { date: string; count: number }[] }) {
  const max = Math.max(1, ...days.map((day) => day.count));
  return (
    <figure className="rounded-2xl border border-line bg-surface/60 p-4">
      <figcaption className="text-sm font-semibold text-white">Erros por dia (últimos {CHART_DAYS} dias)</figcaption>
      <ol className="mt-4 flex h-28 items-end gap-1.5">
        {days.map((day) => (
          <li key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1" aria-label={`${dayLabel(day.date)}: ${day.count} erros`}>
            <span aria-hidden className="text-[0.62rem] text-mist tabular-nums">{day.count > 0 ? day.count : ""}</span>
            <span
              aria-hidden
              className={cn("w-full rounded-t-md", day.count > 0 ? "bg-electric/70" : "bg-line")}
              style={{ height: `${day.count > 0 ? Math.max(6, (day.count / max) * 100) : 3}%` }}
            />
            <span aria-hidden className="text-[0.6rem] text-mist tabular-nums max-sm:hidden">{day.date.slice(8, 10)}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function GroupRow({ group, seenAt }: { group: ErrorGroup; seenAt: string | null }) {
  const isNew = seenAt === null || group.lastAt > seenAt;
  const last = group.latest;
  return (
    <li className="rounded-2xl border border-line bg-surface/60">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-start gap-3 rounded-2xl p-4 focus-visible:outline-2 focus-visible:outline-electric [&::-webkit-details-marker]:hidden">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-xs">
              <span className={cn("rounded-full border px-2 py-0.5 font-semibold", SOURCE_TONE[group.source])}>{ERROR_SOURCE_LABEL[group.source]}</span>
              <span className="text-fog">{group.area}</span>
              {isNew && <span className="rounded-full bg-electric px-2 py-0.5 font-semibold text-ink">Novo</span>}
            </p>
            <p className="mt-2 font-mono text-[0.8rem] leading-snug break-words text-white">{group.message}</p>
            <p className="mt-1.5 text-xs text-mist">
              Última vez {when(group.lastAt)}
              {group.count > 1 && ` · primeira ${when(group.firstAt)}`}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-line-strong px-2.5 py-1 text-xs font-semibold text-white tabular-nums">{group.count}×</span>
          <ChevronDown aria-hidden className="mt-1 size-4 shrink-0 text-mist transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-3 border-t border-line px-4 py-3 text-xs text-fog">
          {last.path && (
            <p>
              <span className="text-mist">Página: </span>
              {last.path}
            </p>
          )}
          {last.userAgent && (
            <p className="break-words">
              <span className="text-mist">Aparelho: </span>
              {last.userAgent}
            </p>
          )}
          {last.detail && <pre className="max-h-56 overflow-auto rounded-xl bg-ink p-3 font-mono text-[0.7rem] leading-relaxed whitespace-pre-wrap text-fog">{last.detail}</pre>}
          {group.count > 1 && (
            <p>
              <span className="text-mist">Últimas vezes: </span>
              {group.events.slice(0, 8).map((event) => when(event.createdAt)).join(" · ")}
            </p>
          )}
        </div>
      </details>
    </li>
  );
}

/** Painel da desenvolvedora: onde o sistema está dando erro, dia a dia. */
export default function ErrorAuditPage() {
  const [now] = useState(() => new Date());
  const [period, setPeriod] = useState<Period>("7");
  const [source, setSource] = useState<SourceFilter>("all");
  const [seenAt] = useState(auditSeenAt);
  const since = useMemo(() => sinceOf(30, now), [now]);
  const events = useAdminQuery((deps) => listErrorEventsSince(deps, since), `error-audit:${since}`);

  useEffect(() => {
    markAuditSeen();
  }, []);

  const all = events.status === "success" ? events.data : null;
  const periodStart = useMemo(() => {
    const today = Date.parse(`${brazilDateOf(now)}T03:00:00Z`);
    return new Date(today - (Number(period) - 1) * DAY_MS).toISOString();
  }, [now, period]);
  const inPeriod = useMemo(() => (all ?? []).filter((event) => event.createdAt >= periodStart), [all, periodStart]);
  const visible = useMemo(() => inPeriod.filter((event) => source === "all" || event.source === source), [inPeriod, source]);
  const groups = useMemo(() => groupErrors(visible), [visible]);
  const pagination = usePagination(groups, { list: "error-audit", resetKey: `${period}|${source}` });
  const days = useMemo(() => dailyErrorCounts(all ?? [], CHART_DAYS, now), [all, now]);
  const today = days[days.length - 1]?.count ?? 0;

  const sourceOptions: FilterChipOption<SourceFilter>[] = [
    { value: "all", label: "Tudo", count: inPeriod.length },
    ...(["site", "panel", "server"] as const).map((value) => ({
      value,
      label: ERROR_SOURCE_LABEL[value],
      count: inPeriod.filter((event) => event.source === value).length,
    })),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Auditoria"
        description="Erros que aconteceram no site, no painel e nas funções de pagamento. O primeiro de cada tipo no dia também chega como aviso no seu celular."
      />
      {events.status === "loading" && <LoadingBlock />}
      {events.status === "error" && <ErrorState message={events.error.message} onRetry={events.reload} />}
      {all && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Kpi label="Hoje" value={String(today)} tone={today > 0 ? "negative" : "positive"} />
            <Kpi label="No período" value={String(inPeriod.length)} />
            <Kpi label="Tipos diferentes" value={String(groupErrors(inPeriod).length)} />
          </div>
          <DailyChart days={days} />
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <FilterChips<Period> label="Período" value={period} options={PERIOD_OPTIONS} onChange={setPeriod} />
            <FilterChips<SourceFilter> label="Onde aconteceu" value={source} options={sourceOptions} onChange={setSource} />
          </div>
          {groups.length === 0 ? (
            <EmptyState title="Nenhum erro nesse período" description="Quando algo der errado no site, no painel ou nos pagamentos, aparece aqui." />
          ) : (
            <div ref={pagination.anchorRef} className="scroll-mt-24 space-y-6">
              <ul className="space-y-2.5">
                {pagination.pageItems.map((group) => (
                  <GroupRow key={group.fingerprint} group={group} seenAt={seenAt} />
                ))}
              </ul>
              <Pagination pagination={pagination} noun={GROUP_NOUN} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
