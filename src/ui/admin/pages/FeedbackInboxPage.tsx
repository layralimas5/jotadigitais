import { ExternalLink } from "lucide-react";
import { useMemo, useState } from "react";
import { listSiteFeedback } from "@/application/feedback-use-cases";
import {
  FEEDBACK_KINDS,
  FEEDBACK_KIND_LABEL,
  awaitsDeveloper,
  withoutContact,
  type FeedbackKind,
  type SiteFeedback,
} from "@/domain/site-feedback";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { useAdminView, useViewAccess, useViewRole } from "../admin-view";
import { LoadingBlock, PageHeader } from "../components/AdminUi";
import { FilterSelect, type FilterOption } from "../components/FilterSelect";
import { Kpi } from "../components/Kpi";
import { Pagination } from "../components/Pagination";
import { SearchInput } from "../components/SearchInput";
import { DeveloperFeedbackRow } from "../feedback/DeveloperFeedbackRow";
import { InboxFeedbackRow } from "../feedback/InboxFeedbackRow";
import { useAdminQuery } from "../hooks";
import type { Noun } from "../lib/use-bulk-delete";
import { usePagination } from "../lib/use-pagination";
import { canOpen, SUPPORT_PATH } from "../navigation";

const MESSAGE_NOUN: Noun = { one: "mensagem", many: "mensagens", feminine: true };
const NO_FEEDBACK: readonly SiteFeedback[] = [];

type StatusFilter = "inbox" | "new" | "archived" | "all";
type KindFilter = FeedbackKind | "all";

const STATUS_OPTIONS: readonly FilterOption<StatusFilter>[] = [
  { value: "inbox", label: "Caixa de entrada" },
  { value: "new", label: "Só as novas" },
  { value: "archived", label: "Arquivadas" },
  { value: "all", label: "Todas" },
];

/** A desenvolvedora filtra pela Ouvidoria dela (arquivar dela), não pela caixa do Jota. */
const DEVELOPER_STATUS_OPTIONS: readonly FilterOption<StatusFilter>[] = [
  { value: "inbox", label: "Caixa de entrada" },
  { value: "archived", label: "Arquivadas" },
  { value: "all", label: "Todas" },
];

const KIND_OPTIONS: readonly FilterOption<KindFilter>[] = [
  { value: "all", label: "Todos os assuntos" },
  ...FEEDBACK_KINDS.map((kind) => ({ value: kind, label: FEEDBACK_KIND_LABEL[kind] })),
];

function matchesDeveloperShelf(feedback: SiteFeedback, filter: StatusFilter): boolean {
  if (filter === "inbox") return feedback.developerShelf === "inbox";
  if (filter === "archived") return feedback.developerShelf === "archived";
  return true;
}

function matchesStatus(feedback: SiteFeedback, filter: StatusFilter): boolean {
  if (filter === "inbox") return feedback.status !== "archived";
  if (filter === "new") return feedback.status === "new";
  if (filter === "archived") return feedback.status === "archived";
  return true;
}

function matchesQuery(feedback: SiteFeedback, query: string): boolean {
  const term = query.trim().toLowerCase();
  if (!term) return true;
  const digits = term.replace(/\D/g, "");
  return (
    feedback.message.toLowerCase().includes(term) ||
    (feedback.name?.toLowerCase().includes(term) ?? false) ||
    (digits !== "" && (feedback.whatsapp?.includes(digits) ?? false))
  );
}

export default function FeedbackInboxPage() {
  const inbox = useAdminQuery(listSiteFeedback, "admin-site-feedback");
  const { previewing } = useAdminView();
  const access = useViewAccess();
  // A desenvolvedora acompanha a ouvidoria só para ler: a caixa (lida, arquivada, no site) é do Jota.
  const viewOnly = useViewRole() === "developer";
  const canOpenSupport = access !== null && canOpen(access, SUPPORT_PATH);
  const [status, setStatus] = useState<StatusFilter>("inbox");
  const [kind, setKind] = useState<KindFilter>("all");
  const [query, setQuery] = useState("");
  const all = useMemo(() => {
    if (inbox.status !== "success") return NO_FEEDBACK;
    return viewOnly ? inbox.data.filter((feedback) => feedback.developerShelf !== "deleted").map(withoutContact) : inbox.data;
  }, [inbox, viewOnly]);

  const visible = useMemo(
    () =>
      all.filter(
        (feedback) =>
          (viewOnly ? matchesDeveloperShelf(feedback, status) : matchesStatus(feedback, status)) &&
          (kind === "all" || feedback.kind === kind) &&
          matchesQuery(feedback, query),
      ),
    [all, status, kind, query, viewOnly],
  );
  const pagination = usePagination(visible, { list: "site-feedback", resetKey: `${status}|${kind}|${query}` });

  const newCount = all.filter((feedback) => feedback.status === "new").length;
  const ideaCount = all.filter((feedback) => feedback.kind === "idea" && feedback.status !== "archived").length;
  const forwardedCount = all.filter((feedback) => feedback.forwardedAt !== null || feedback.ticketId !== null).length;
  // O que o Jota encaminhou e ainda não virou chamado: o painel à parte da desenvolvedora.
  const waiting = useMemo(() => (viewOnly ? all.filter(awaitsDeveloper) : NO_FEEDBACK), [all, viewOnly]);
  const waitingPagination = usePagination(waiting, { list: "site-feedback-forwarded", resetKey: "" });
  const onSiteCount = all.filter((feedback) => feedback.publishedAt !== null).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ouvidoria"
        description={
          viewOnly
            ? "O que os visitantes mandam pela página Ouvidoria do site. O que o Jota encaminha para você fica no topo, pronto para virar chamado. Abra qualquer mensagem para ler inteira, abrir um chamado, arquivar ou excluir. Arquivar e excluir valem só aqui: a caixa e o contato do cliente são do Jota."
            : "Ideias, problemas, elogios e reclamações que chegam pela página Ouvidoria do site. O que fizer sentido, encaminhe para a desenvolvedora; o resto, arquive. Elogio bom você põe na home com “Mostrar no site”."
        }
      />

      {inbox.status === "loading" && <LoadingBlock />}
      {inbox.status === "error" && <ErrorState message={inbox.error.message} onRetry={inbox.reload} />}
      {inbox.status === "success" && all.length === 0 && (
        <EmptyState
          title="Nenhuma mensagem ainda"
          description="O link “Ouvidoria” fica no rodapé do site. Quando alguém mandar uma mensagem, ela aparece aqui e no sininho."
        />
      )}
      {viewOnly && inbox.status === "success" && (
        <section aria-labelledby="encaminhadas-title" className="rounded-3xl border border-violet/30 bg-violet/[0.06] p-4 sm:p-5">
          <h2 id="encaminhadas-title" className="font-display text-lg font-semibold text-white">
            Encaminhadas pelo Jota{waiting.length > 0 && <span className="ml-2 text-sm font-medium text-violet-200 tabular-nums">{waiting.length}</span>}
          </h2>
          <p className="mt-1 text-sm text-mist">Mensagens que ele quer que você veja. Abra o chamado da que fizer sentido.</p>
          {waiting.length === 0 ? (
            <p className="mt-4 text-sm text-fog">Nada esperando você por aqui.</p>
          ) : (
            <div ref={waitingPagination.anchorRef} className="mt-4 scroll-mt-24 space-y-6">
              <ul className="grid grid-cols-1 gap-2.5">
                {waitingPagination.pageItems.map((feedback) => (
                  <DeveloperFeedbackRow
                    key={feedback.id}
                    feedback={feedback}
                    readOnly={previewing}
                    quickTicket
                    canOpenSupport={canOpenSupport}
                    onChanged={inbox.reload}
                  />
                ))}
              </ul>
              <Pagination pagination={waitingPagination} noun={MESSAGE_NOUN} />
            </div>
          )}
        </section>
      )}
      {all.length > 0 && (
        <>
          {viewOnly && <h2 className="font-display text-lg font-semibold text-white">Todas as mensagens</h2>}
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Novas" value={String(newCount)} hint="Ainda não lidas" />
            <Kpi label="Ideias" value={String(ideaCount)} hint="Fora as arquivadas" />
            <Kpi label={viewOnly ? "Encaminhadas para você" : "Encaminhadas para a Layra"} value={String(forwardedCount)} />
            <Kpi label="Elogios no site" value={String(onSiteCount)} hint="Só com o primeiro nome" />
          </dl>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="min-w-0 lg:flex-1">
              <SearchInput label="Buscar na ouvidoria" placeholder={viewOnly ? "Buscar na mensagem ou no nome" : "Buscar na mensagem, nome ou WhatsApp"} value={query} onChange={setQuery} />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:flex sm:shrink-0">
              <FilterSelect label="Situação" value={status} options={viewOnly ? DEVELOPER_STATUS_OPTIONS : STATUS_OPTIONS} onChange={setStatus} />
              <FilterSelect label="Assunto" value={kind} options={KIND_OPTIONS} onChange={setKind} />
            </div>
          </div>
          {visible.length === 0 ? (
            <EmptyState title="Nenhuma mensagem com esses filtros" description="Troque a situação ou o assunto." />
          ) : (
            <div ref={pagination.anchorRef} className="scroll-mt-24 space-y-6">
              <ul className="grid grid-cols-1 gap-2.5">
                {pagination.pageItems.map((feedback) =>
                  viewOnly ? (
                    <DeveloperFeedbackRow key={feedback.id} feedback={feedback} readOnly={previewing} canOpenSupport={canOpenSupport} onChanged={inbox.reload} />
                  ) : (
                    <InboxFeedbackRow key={feedback.id} feedback={feedback} readOnly={previewing} canOpenSupport={canOpenSupport} onChanged={inbox.reload} />
                  ),
                )}
              </ul>
              <Pagination pagination={pagination} noun={MESSAGE_NOUN} />
            </div>
          )}
        </>
      )}
      <p className="flex items-start gap-2 text-xs text-mist">
        <ExternalLink aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        <span>
          A página pública fica em{" "}
          <a href="/ouvidoria" target="_blank" rel="noreferrer" className="text-electric-soft underline underline-offset-4">
            /ouvidoria<span className="sr-only"> (abre em outra aba)</span>
          </a>
          . Nome e WhatsApp são opcionais para quem escreve.
        </span>
      </p>
    </div>
  );
}
