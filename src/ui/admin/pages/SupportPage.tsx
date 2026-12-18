import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, ChevronDown, Crosshair, FilterX, Layers, ListTodo, MessageSquare, Paperclip, Plus, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { listSupportLabels, listSupportTickets } from "@/application/support-use-cases";
import {
  canChangeSupportStatus,
  canDeleteSupportTicket,
  canManageSupportLabels,
  canMergeSupportTickets,
  inPeriod,
  isPendingTicket,
  supportRoleOf,
  matchesAge,
  orderTickets,
  needsActionFrom,
  wasApprovedByAdmin,
  SUPPORT_AGE_LABEL,
  SUPPORT_AGES,
  SUPPORT_KIND_LABEL,
  SUPPORT_KINDS,
  SUPPORT_PERIOD_LABEL,
  SUPPORT_PERIODS,
  SUPPORT_PRIORITIES,
  SUPPORT_PRIORITY_LABEL,
  SUPPORT_SORT_LABEL,
  SUPPORT_SORTS,
  SUPPORT_STATUS_LABEL,
  SUPPORT_STATUS_ORDER,
  type SupportAge,
  type SupportKind,
  type SupportLabel,
  type SupportPeriod,
  type SupportPriority,
  type SupportRole,
  type SupportSort,
  type SupportStatus,
  type SupportTicket,
} from "@/domain/support-ticket";
import { Button, ButtonLink } from "@/ui/components/Button";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { AnimatedHourglass } from "@/ui/components/AnimatedHourglass";
import { cn } from "@/ui/lib/cn";
import { Fab, LoadingBlock, PageHeader } from "../components/AdminUi";
import { FilterSelect } from "../components/FilterSelect";
import { Pagination } from "../components/Pagination";
import { useAdminQuery, usePolling } from "../hooks";
import { formatRelative } from "../lib/dates";
import type { Noun } from "../lib/use-bulk-delete";
import { usePagination } from "../lib/use-pagination";
import { useViewRole } from "../admin-view";
import { LABEL_TONE } from "../support/label-tone";
import { LabelManager } from "../support/LabelManager";
import { LabelPicker } from "../support/LabelPicker";
import { PRIORITY_TONE } from "../support/priority-tone";
import { LastMessageNote } from "../support/LastMessageNote";
import { QueueAgeBadge } from "../support/QueueAgeBadge";
import { TicketSeenMark } from "../support/SeenIndicator";
import { StatusPicker } from "../support/StatusPicker";
import { ApproveTicketButton } from "../support/ApproveTicketButton";
import { DeliveryBadges } from "../support/DeliveryBadges";
import { StaleBadge } from "../support/StaleBadge";
import { NudgedBadge } from "../support/NudgeAdmin";
import {
  ApprovedByAdminBadge,
  InternalBadge,
  authorNameOf,
  KIND_ICON,
  NeedsYouBadge,
  SupportAreaBadge,
  SupportLabelBadge,
  SupportPriorityBadge,
  SupportStatusBadge,
} from "../support/SupportBadges";
import { DeleteTicketButton } from "../support/DeleteTicketButton";
import { MergeDialog } from "../support/MergeDialog";
import { useToast } from "../toast";
import { TicketProgress } from "../support/TicketProgress";
import { OffHoursNotice } from "../support/OffHoursNotice";

type StatusFilter = "mine" | "active" | SupportStatus | "all";
type KindFilter = SupportKind | "all";
type PriorityFilter = SupportPriority | "all";
/** "all", "none" (sem etiqueta) ou o id da etiqueta. */
type LabelFilter = string;

interface Filters {
  sort: SupportSort;
  age: SupportAge;
  period: SupportPeriod;
  status: StatusFilter;
  kind: KindFilter;
  priority: PriorityFilter;
  label: LabelFilter;
}

const DEFAULT_FILTERS: Filters = { sort: "priority", age: "all", period: "all", status: "active", kind: "all", priority: "all", label: "all" };

const NEW_TICKET_PATH = "/admin/suporte/novo";

const TICKET_NOUN: Noun = { one: "chamado", many: "chamados", feminine: false };

/** Chamado recém-aberto que a ficha manda para a listagem abrir no andamento. */
function openedTicketIdOf(state: unknown): string | null {
  if (typeof state !== "object" || state === null || !("openedTicketId" in state)) return null;
  const { openedTicketId } = state;
  return typeof openedTicketId === "string" ? openedTicketId : null;
}
const REFRESH_MS = 30_000;

const STATUS_FILTERS: Record<StatusFilter, (ticket: SupportTicket, role: SupportRole) => boolean> = {
  mine: needsActionFrom,
  active: isPendingTicket,
  in_progress: (ticket) => ticket.status === "in_progress",
  open: (ticket) => ticket.status === "open",
  waiting: (ticket) => ticket.status === "waiting",
  done: (ticket) => ticket.status === "done",
  all: () => true,
};

const STATUS_FILTER_LABEL: Record<StatusFilter, string> = {
  mine: "Precisa de mim",
  active: "Em aberto",
  in_progress: "Fazendo agora",
  open: "Pendentes",
  waiting: "Aguardando o Jota",
  done: "Finalizados",
  all: "Todas as situações",
};

const STATUS_FILTER_ORDER: readonly StatusFilter[] = ["active", "mine", ...SUPPORT_STATUS_ORDER, "all"];

const DESCRIPTION: Record<SupportRole, string> = {
  admin: "Seus pedidos de ajuste, melhoria e pendências do sistema e do site. Abra a setinha de cada chamado para ver o andamento.",
  developer: "Os pedidos do Jota. Filtre o que priorizar, marque a etiqueta e abra a setinha para ver o andamento.",
};

function matchesFilters(ticket: SupportTicket, filters: Filters, role: SupportRole): boolean {
  return (
    matchesAge(ticket, filters.age) &&
    inPeriod(ticket, filters.period) &&
    STATUS_FILTERS[filters.status](ticket, role) &&
    (filters.kind === "all" || ticket.kind === filters.kind) &&
    (filters.priority === "all" || ticket.priority === filters.priority) &&
    (filters.label === "all" || (filters.label === "none" ? ticket.labelId === null : ticket.labelId === filters.label))
  );
}

const withCount = (label: string, count: number) => `${label} (${count})`;

// ---------------------------------------------------------------------------
// Barra de filtros
// ---------------------------------------------------------------------------

interface FilterBarProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
  tickets: readonly SupportTicket[];
  labels: readonly SupportLabel[];
  role: SupportRole;
}

function FilterBar({ filters, onChange, tickets, labels, role }: FilterBarProps) {
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => onChange({ ...filters, [key]: value });
  /** Conta com todos os outros filtros aplicados, para o número bater com o que vai aparecer. */
  const countWith = (patch: Partial<Filters>) => tickets.filter((ticket) => matchesFilters(ticket, { ...filters, ...patch }, role)).length;
  const changed = (Object.keys(DEFAULT_FILTERS) as (keyof Filters)[]).some((key) => filters[key] !== DEFAULT_FILTERS[key]);

  return (
    <section aria-label="Filtros dos chamados" className="rounded-3xl border border-line bg-surface/40 p-3 sm:p-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-7">
        <FilterSelect
          label="Ordenar"
          value={filters.sort}
          onChange={(value) => set("sort", value)}
          options={SUPPORT_SORTS.map((value) => ({ value, label: SUPPORT_SORT_LABEL[value] }))}
        />
        <FilterSelect
          label="Tempo na fila"
          value={filters.age}
          onChange={(value) => set("age", value)}
          options={SUPPORT_AGES.map((value) => ({
            value,
            label: value === "all" ? SUPPORT_AGE_LABEL[value] : withCount(SUPPORT_AGE_LABEL[value], countWith({ age: value })),
          }))}
        />
        <FilterSelect
          label="Última movimentação"
          value={filters.period}
          onChange={(value) => set("period", value)}
          options={SUPPORT_PERIODS.map((value) => ({ value, label: SUPPORT_PERIOD_LABEL[value] }))}
        />
        <FilterSelect
          label="Situação"
          value={filters.status}
          onChange={(value) => set("status", value)}
          options={STATUS_FILTER_ORDER.map((value) => ({ value, label: withCount(STATUS_FILTER_LABEL[value], countWith({ status: value })) }))}
        />
        <FilterSelect
          label="Tipo"
          value={filters.kind}
          onChange={(value) => set("kind", value)}
          options={[
            { value: "all" as const, label: "Todos os tipos" },
            ...SUPPORT_KINDS.map((value) => ({ value, label: withCount(SUPPORT_KIND_LABEL[value], countWith({ kind: value })) })),
          ]}
        />
        <FilterSelect
          label="Prioridade"
          value={filters.priority}
          onChange={(value) => set("priority", value)}
          options={[
            { value: "all" as const, label: "Todas as prioridades" },
            ...SUPPORT_PRIORITIES.map((value) => ({
              value,
              label: withCount(SUPPORT_PRIORITY_LABEL[value], countWith({ priority: value })),
              dotClassName: PRIORITY_TONE[value].dot,
            })),
          ]}
        />
        <FilterSelect
          label="Etiqueta"
          value={filters.label}
          onChange={(value) => set("label", value)}
          className="col-span-2 sm:col-span-1 lg:col-span-2 2xl:col-span-1"
          options={[
            { value: "all", label: "Todas as etiquetas" },
            { value: "none", label: withCount("Sem etiqueta", countWith({ label: "none" })), dotClassName: "border border-white/30" },
            ...labels.map((label) => ({ value: label.id, label: withCount(label.name, countWith({ label: label.id })), dotClassName: LABEL_TONE[label.color].dot })),
          ]}
        />
      </div>
      {changed && (
        <button
          type="button"
          onClick={() => onChange(DEFAULT_FILTERS)}
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-mist hover:text-white"
        >
          <FilterX aria-hidden className="size-3.5" /> Limpar filtros
        </button>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Lista
// ---------------------------------------------------------------------------

/** Marcação para juntar chamados: só existe com o modo de juntar ligado. */
interface RowSelection {
  checked: boolean;
  onChange: () => void;
}

interface RowProps {
  ticket: SupportTicket;
  role: SupportRole;
  labels: readonly SupportLabel[];
  expanded: boolean;
  onToggle: () => void;
  onChanged: () => void;
  selection?: RowSelection;
}

function LabelCell({ ticket, role, labels, onChanged }: Omit<RowProps, "expanded" | "onToggle" | "selection">) {
  if (canManageSupportLabels(role)) {
    return <LabelPicker ticketId={ticket.id} ticketTitle={ticket.title} labelId={ticket.labelId} labels={labels} role={role} onChanged={onChanged} />;
  }
  const label = labels.find((item) => item.id === ticket.labelId);
  return label ? <SupportLabelBadge label={label} /> : <span className="text-xs text-mist">Sem etiqueta</span>;
}

/** O que espera o Jota e o foco do momento ganham borda colorida. */
const ROW_BORDER: Record<SupportStatus, string> = {
  waiting: "border-amber-300/40",
  in_progress: "border-electric/40",
  open: "border-line",
  done: "border-line",
};

function MergedCountBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-electric/30 bg-electric/10 px-2 py-0.5 text-[0.7rem] font-medium text-electric-soft">
      <Layers aria-hidden className="size-3" /> +{count} juntado{count > 1 ? "s" : ""}
    </span>
  );
}

function TicketRow({ ticket, role, labels, expanded, onToggle, onChanged, selection }: RowProps) {
  const reduceMotion = useReducedMotion();
  const KindIcon = KIND_ICON[ticket.kind];
  const panelId = `andamento-${ticket.id}`;
  const replies = ticket.replies.length;
  const files = ticket.attachments.length;

  return (
    <li
      className={cn(
        "rounded-2xl border bg-surface/60 transition-colors",
        ROW_BORDER[ticket.status],
        expanded && "bg-surface",
        selection?.checked && "border-electric bg-electric/[0.06]",
      )}
    >
      <div className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_7.5rem_11.5rem_13rem_2.5rem] lg:items-center lg:gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {selection && (
              <input
                type="checkbox"
                checked={selection.checked}
                onChange={selection.onChange}
                aria-label={`Juntar “${ticket.title}”`}
                className="size-4 cursor-pointer accent-[#2799ff]"
              />
            )}
            <span className="inline-flex items-center gap-1 text-xs text-mist">
              <KindIcon aria-hidden className="size-3.5" /> {SUPPORT_KIND_LABEL[ticket.kind]}
            </span>
            <MergedCountBadge count={ticket.merged.length} />
            <SupportAreaBadge area={ticket.area} />
            {ticket.internal && <InternalBadge />}
            {needsActionFrom(ticket, role) && <NeedsYouBadge />}
            <NudgedBadge ticket={ticket} />
            {wasApprovedByAdmin(ticket) && <ApprovedByAdminBadge />}
            <DeliveryBadges ticket={ticket} />
          </div>
          <h2 className="mt-1.5 truncate font-semibold text-white">
            <Link to={`/admin/suporte/${ticket.id}`} className="hover:text-electric-soft">
              {ticket.title}
            </Link>
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-mist">
            <QueueAgeBadge ticket={ticket} />
            <StaleBadge ticket={ticket} />
            <span>
              {authorNameOf(ticket.author)} · mexido {formatRelative(ticket.updatedAt)}
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageSquare aria-hidden className="size-3.5" /> {replies}
            </span>
            {files > 0 && (
              <span className="inline-flex items-center gap-1">
                <Paperclip aria-hidden className="size-3.5" /> {files}
              </span>
            )}
            <TicketSeenMark ticket={ticket} role={role} />
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3 empty:hidden">
            <LastMessageNote ticket={ticket} role={role} />
            <ApproveTicketButton ticket={ticket} role={role} onApproved={onChanged} className="h-9 px-4" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:contents">
          <div>
            <SupportPriorityBadge priority={ticket.priority} />
          </div>
          <div className={canChangeSupportStatus(role) ? "min-w-40 flex-1 lg:min-w-0" : undefined}>
            {canChangeSupportStatus(role) ? (
              <StatusPicker ticketId={ticket.id} ticketTitle={ticket.title} status={ticket.status} internal={ticket.internal} role={role} onChanged={onChanged} />
            ) : (
              <SupportStatusBadge status={ticket.status} />
            )}
          </div>
          <div className="min-w-44 flex-1 lg:min-w-0">
            <LabelCell ticket={ticket} role={role} labels={labels} onChanged={onChanged} />
          </div>
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-controls={panelId}
            aria-label={expanded ? `Fechar andamento de ${ticket.title}` : `Ver andamento de ${ticket.title}`}
            className="ml-auto grid size-10 shrink-0 place-items-center rounded-full border border-line-strong text-mist transition-colors hover:border-white/30 hover:text-white lg:ml-0"
          >
            <ChevronDown aria-hidden className={cn("size-5 transition-transform duration-200", expanded && "rotate-180 text-white")} />
          </button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            id={panelId}
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="border-t border-line px-4 py-4 sm:px-5">
              <TicketProgress
                ticket={ticket}
                actions={canDeleteSupportTicket(role) ? <DeleteTicketButton ticket={ticket} role={role} onDeleted={onChanged} /> : undefined}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

/** Cabeçalho das colunas, só no computador. */
function ListHeader() {
  return (
    <div
      aria-hidden
      className="hidden px-4 text-xs font-medium text-mist lg:grid lg:grid-cols-[minmax(0,1fr)_7.5rem_11.5rem_13rem_2.5rem] lg:gap-4"
    >
      <span>Chamado</span>
      <span>Prioridade</span>
      <span>Situação</span>
      <span>Etiqueta</span>
      <span className="sr-only">Andamento</span>
    </div>
  );
}

interface StatusGroupCopy {
  icon: LucideIcon | typeof AnimatedHourglass;
  /** Frase curta sob o título, escrita para quem está vendo. */
  hint: Record<SupportRole, string>;
  tone: string;
  /** Animação do ícone, só no que está em andamento. */
  iconClassName?: string;
}

const STATUS_GROUP: Record<SupportStatus, StatusGroupCopy> = {
  waiting: {
    icon: AnimatedHourglass,
    hint: { admin: "Precisa da sua análise, resposta ou aprovação.", developer: "Esperando o Jota analisar, responder ou aprovar." },
    tone: "text-amber-200",
  },
  in_progress: {
    icon: Crosshair,
    hint: { admin: "O que a Layra está fazendo agora.", developer: "O seu foco no momento." },
    tone: "text-electric-soft",
    iconClassName: "motion-safe:animate-[spin_3s_linear_infinite]",
  },
  open: {
    icon: ListTodo,
    hint: { admin: "Na fila da Layra.", developer: "Na sua fila. Use Ordenar para ver primeiro o que espera há mais tempo." },
    tone: "text-pink",
  },
  done: {
    icon: CheckCircle2,
    hint: { admin: "Resolvidos.", developer: "Resolvidos." },
    tone: "text-emerald-300",
  },
};

/** A lista já vem ordenada; aqui só separa por situação, na ordem de SUPPORT_STATUS_ORDER. */
function groupByStatus(tickets: readonly SupportTicket[]): { status: SupportStatus; tickets: SupportTicket[] }[] {
  return SUPPORT_STATUS_ORDER.map((status) => ({ status, tickets: tickets.filter((ticket) => ticket.status === status) })).filter(
    (group) => group.tickets.length > 0,
  );
}

interface StatusGroupProps extends Omit<RowProps, "ticket" | "expanded" | "onToggle" | "selection"> {
  status: SupportStatus;
  tickets: SupportTicket[];
  /** Quantos chamados o grupo tem em todas as páginas. */
  total: number;
  expanded: ReadonlySet<string>;
  onToggle: (id: string) => void;
  /** Com o modo de juntar ligado: os marcados e como marcar. */
  selection: { selected: ReadonlySet<string>; onToggle: (id: string) => void } | null;
}

function StatusGroup({ status, tickets, total, role, labels, expanded, onToggle, onChanged, selection }: StatusGroupProps) {
  const { icon: Icon, hint, tone, iconClassName } = STATUS_GROUP[status];
  const headingId = `grupo-${status}`;
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line pb-2">
        <h2 id={headingId} className={cn("flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase", tone)}>
          <Icon aria-hidden className={cn("size-4", iconClassName)} /> {SUPPORT_STATUS_LABEL[status]}
          <span className="rounded-full border border-line-strong px-2 py-0.5 text-[0.7rem] tracking-normal text-fog">{total}</span>
        </h2>
        <p className="text-xs text-mist">{hint[role]}</p>
      </header>
      <ListHeader />
      <ul aria-label={SUPPORT_STATUS_LABEL[status]} className="grid gap-2">
        {tickets.map((ticket) => (
          <TicketRow
            key={ticket.id}
            ticket={ticket}
            role={role}
            labels={labels}
            expanded={expanded.has(ticket.id)}
            onToggle={() => onToggle(ticket.id)}
            onChanged={onChanged}
            selection={selection ? { checked: selection.selected.has(ticket.id), onChange: () => selection.onToggle(ticket.id) } : undefined}
          />
        ))}
      </ul>
    </section>
  );
}

export default function SupportPage() {
  // No modo "ver como o Jota" a tela é a dele: sem etiquetas para editar nem controle de situação.
  const role = supportRoleOf(useViewRole() ?? "admin");
  const tickets = useAdminQuery((deps) => listSupportTickets(deps, role), `admin-support-${role}`);
  const labels = useAdminQuery(listSupportLabels, "admin-support-labels");
  // Com a aba escondida não consulta: a volta para a aba já relê na hora (usePolling).
  const reloadWhenVisible = useCallback(() => {
    if (document.visibilityState === "visible") tickets.reload();
  }, [tickets.reload]);
  usePolling(reloadWhenVisible, REFRESH_MS);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const openedTicketId = openedTicketIdOf(useLocation().state);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(openedTicketId ? [openedTicketId] : []));
  const data = tickets.status === "success" ? tickets.data : null;
  const labelList = labels.status === "success" ? labels.data : [];
  const visible = useMemo(
    () => (data ? orderTickets(data.filter((ticket) => matchesFilters(ticket, filters, role)), filters.sort) : []),
    [data, filters, role],
  );

  const groups = useMemo(() => groupByStatus(visible), [visible]);
  const groupTotals = useMemo(() => new Map(groups.map((group) => [group.status, group.tickets.length])), [groups]);
  /** Na ordem da tela (agrupada por situação), para cada página continuar de onde a outra parou. */
  const ordered = useMemo(() => groups.flatMap((group) => group.tickets), [groups]);
  const pagination = usePagination(ordered, { list: "support", resetKey: [role, ...Object.values(filters)].join("|") });
  useRevealOpenedTicket(openedTicketId, ordered, pagination.showItemAt);

  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const reloadAll = () => {
    tickets.reload();
    labels.reload();
  };

  const merging = useMergeSelection(data ?? [], reloadAll);
  const canMerge = canMergeSupportTickets(role) && data !== null && data.length > 1;

  return (
    <div className="space-y-6">
      <OffHoursNotice role={role} />
      <PageHeader
        title="Suporte"
        description={DESCRIPTION[role]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canMerge && (
              <Button variant="secondary" aria-pressed={merging.active} onClick={merging.active ? merging.stop : merging.start}>
                <Layers aria-hidden className="size-4" /> {merging.active ? "Cancelar juntar" : "Juntar chamados"}
              </Button>
            )}
            {canManageSupportLabels(role) && <LabelManager labels={labelList} role={role} onChanged={reloadAll} />}
            <ButtonLink to={NEW_TICKET_PATH} className="max-md:hidden">
              <Plus aria-hidden className="size-4" /> Novo chamado
            </ButtonLink>
          </div>
        }
      />

      {tickets.status === "loading" && <LoadingBlock />}
      {tickets.status === "error" && <ErrorState message={tickets.error.message} onRetry={tickets.reload} />}
      {data && data.length === 0 && (
        <EmptyState
          title="Nenhum chamado ainda"
          description="Viu algo errado, teve uma ideia de melhoria ou tem uma pendência no sistema ou no site? Abra um chamado e conte o que precisa."
          action={
            <ButtonLink to={NEW_TICKET_PATH}>
              <Plus aria-hidden className="size-4" /> Abrir chamado
            </ButtonLink>
          }
        />
      )}
      {data && data.length > 0 && (
        <>
          <FilterBar filters={filters} onChange={setFilters} tickets={data} labels={labelList} role={role} />
          {merging.active && (
            <p role="status" className="rounded-2xl border border-electric/30 bg-electric/[0.06] px-4 py-3 text-sm text-fog">
              Marque os chamados que pedem a mesma coisa. Depois é só escolher qual fica como principal.
            </p>
          )}
          {visible.length === 0 ? (
            <EmptyState
              title="Nenhum chamado com esses filtros"
              description="Troque o tempo na fila, a situação ou a prioridade para ver os outros."
              action={
                <Button variant="secondary" onClick={() => setFilters(DEFAULT_FILTERS)}>
                  <FilterX aria-hidden className="size-4" /> Limpar filtros
                </Button>
              }
            />
          ) : (
            <div ref={pagination.anchorRef} className="scroll-mt-24 space-y-8">
              {groupByStatus(pagination.pageItems).map((group) => (
                <StatusGroup
                  key={group.status}
                  status={group.status}
                  tickets={group.tickets}
                  total={groupTotals.get(group.status) ?? group.tickets.length}
                  role={role}
                  labels={labelList}
                  expanded={expanded}
                  onToggle={toggle}
                  onChanged={reloadAll}
                  selection={merging.active ? { selected: merging.selected, onToggle: merging.toggle } : null}
                />
              ))}
              <Pagination pagination={pagination} noun={TICKET_NOUN} />
            </div>
          )}
        </>
      )}
      {merging.active ? (
        <MergeBar count={merging.selected.size} onCancel={merging.stop} onMerge={merging.review} />
      ) : (
        <Fab to={NEW_TICKET_PATH} label="Novo chamado" />
      )}
      <MergeDialog tickets={merging.reviewing} role={role} onClose={merging.closeReview} onMerged={merging.done} />
    </div>
  );
}

/** Chamado recém-aberto: a lista abre na página dele uma vez, para ele não ficar escondido em outra página. */
function useRevealOpenedTicket(openedTicketId: string | null, ordered: readonly SupportTicket[], showItemAt: (index: number) => void) {
  const revealed = useRef(false);
  useEffect(() => {
    if (revealed.current || !openedTicketId) return;
    const index = ordered.findIndex((ticket) => ticket.id === openedTicketId);
    if (index < 0) return;
    revealed.current = true;
    showItemAt(index);
  }, [openedTicketId, ordered, showItemAt]);
}

/** Modo de juntar: marca os chamados, revisa na janela e, juntando, volta para a lista normal. */
function useMergeSelection(tickets: readonly SupportTicket[], onMerged: () => void) {
  const toast = useToast();
  const [active, setActive] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [reviewing, setReviewing] = useState<SupportTicket[] | null>(null);
  const stop = () => {
    setActive(false);
    setSelected(new Set());
    setReviewing(null);
  };
  return {
    active,
    selected,
    reviewing,
    start: () => setActive(true),
    stop,
    toggle: (id: string) =>
      setSelected((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    review: () => setReviewing(tickets.filter((ticket) => selected.has(ticket.id))),
    closeReview: () => setReviewing(null),
    done: (target: SupportTicket, count: number) => {
      toast.show(`${count} chamado${count > 1 ? "s" : ""} juntado${count > 1 ? "s" : ""} em “${target.title}”.`);
      stop();
      onMerged();
    },
  };
}

function MergeBar({ count, onCancel, onMerge }: { count: number; onCancel: () => void; onMerge: () => void }) {
  return (
    <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center gap-3 rounded-2xl border border-line-strong bg-surface/95 p-3 shadow-2xl backdrop-blur md:bottom-6">
      <p className="flex-1 text-sm text-fog" aria-live="polite">
        {count === 0 ? "Nenhum chamado marcado" : `${count} marcado${count > 1 ? "s" : ""}`}
        {count === 1 && <span className="text-mist"> · marque mais um</span>}
      </p>
      <Button variant="ghost" onClick={onCancel}>
        Cancelar
      </Button>
      <Button onClick={onMerge} disabled={count < 2}>
        <Layers aria-hidden className="size-4" /> Juntar
      </Button>
    </div>
  );
}
