import { Plus } from "lucide-react";
import { createContext, useContext, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { loadAffiliatesBoard } from "@/application/affiliate-use-cases";
import { deletePartners, listPartnerSummaries } from "@/application/admin-use-cases";
import { loadReferralMatches } from "@/application/referral-match-use-cases";
import { formatBRL } from "@/domain/money";
import type { Partner, PartnerSummary } from "@/domain/partner";
import { REFERRAL_PAYOUT_POINTS } from "@/domain/referral";
import { ButtonLink } from "@/ui/components/Button";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { cn } from "@/ui/lib/cn";
import { Fab, LoadingBlock, PageHeader } from "../components/AdminUi";
import { DeleteDialog, MobileSelectAll, RowTrashButton, SelectAllCheckbox, SelectCheckbox, SelectionBar } from "../components/BulkSelection";
import { Kpi } from "../components/Kpi";
import { Pagination } from "../components/Pagination";
import { PersonAvatar } from "../components/PersonAvatar";
import { SearchInput } from "../components/SearchInput";
import { useAdminQuery } from "../hooks";
import { AffiliateGiftsTab } from "../affiliates/AffiliateGiftsTab";
import { AffiliateMuralTab } from "../affiliates/AffiliateMuralTab";
import { AffiliatePayoutsTab } from "../affiliates/AffiliatePayoutsTab";
import { AffiliateProgramTab } from "../affiliates/AffiliateProgramTab";
import { AffiliatesTab } from "../affiliates/AffiliatesTab";
import { PartnersTabBar, usePartnersTab, type PartnersTab } from "../affiliates/PartnersTabs";
import { ReferralMatchesTab } from "../affiliates/ReferralMatchesTab";
import { formatPercent } from "../lib/percent";
import { useBulkDelete, type Noun } from "../lib/use-bulk-delete";
import { usePagination } from "../lib/use-pagination";
import { useSelection, type Selection } from "../lib/use-selection";
import { PayoutDueBadge, ReferralPayoutAlerts } from "../partners/ReferralPayout";
import { SupplierPartnersOffNotice, useStoreFeatures, type StoreFeaturesState } from "../partners/supplier-partners";

const PARTNER_NOUN: Noun = { one: "parceiro", many: "parceiros", feminine: false };

const DELETE_CONSEQUENCE =
  "As contas que eram dele continuam no estoque, mas ficam sem parceiro, e a comissão dele sai dos relatórios. Não dá para desfazer.";

/** Parceiros fornecedores desligados: o parceiro só indica clientes. */
const REFERRAL_DELETE_CONSEQUENCE = "Os clientes que ele indicou continuam cadastrados, mas deixam de somar pontos para ele. Não dá para desfazer.";


/** Estoque, vendas e comissão de fornecedor na lista. Vale para a tabela, os cards e o nome de cada parceiro. */
const SupplierColumns = createContext(false);

const partnerPath = (summary: PartnerSummary) => `/admin/parceiros/${summary.partner.id}`;

function matches(summary: PartnerSummary, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const { name, instagram, whatsapp } = summary.partner;
  const digits = needle.replace(/\D/g, "");
  return (
    name.toLowerCase().includes(needle) ||
    (instagram ?? "").toLowerCase().includes(needle) ||
    (digits.length >= 3 && (whatsapp ?? "").includes(digits))
  );
}

function InactiveBadge() {
  return <span className="rounded-full border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[0.68rem] font-semibold text-mist">Inativo</span>;
}

function PartnerIdentity({ summary }: { summary: PartnerSummary }) {
  const { partner } = summary;
  const supplier = useContext(SupplierColumns);
  return (
    <div className="flex min-w-0 items-center gap-3">
      <PersonAvatar name={partner.name} />
      <div className="min-w-0">
        <p className="flex items-center gap-2">
          <Link
            to={partnerPath(summary)}
            className="truncate font-semibold text-white after:absolute after:inset-0 hover:text-electric-soft focus-visible:outline-none"
          >
            {partner.name}
          </Link>
          {summary.payoutsDue > 0 && <PayoutDueBadge />}
          {!partner.active && <InactiveBadge />}
        </p>
        {supplier && <p className="truncate text-xs text-mist">{formatPercent(partner.commissionPercent)} de comissão</p>}
      </div>
    </div>
  );
}

interface ListProps {
  summaries: PartnerSummary[];
  selection: Selection;
  onDelete: (summary: PartnerSummary) => void;
}

function PartnersTable({ summaries, selection, onDelete }: ListProps) {
  const supplier = useContext(SupplierColumns);
  return (
    <div className="hidden overflow-hidden rounded-3xl border border-line lg:block">
      <table className="w-full text-left text-sm">
        <thead className="bg-surface text-xs text-mist">
          <tr>
            <th scope="col" className="w-12 py-1.5 pl-3">
              <SelectAllCheckbox selection={selection} total={summaries.length} />
            </th>
            <th scope="col" className="py-3 pr-5 pl-1 font-medium">Parceiro</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Indicados</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Pontos</th>
            {supplier && (
              <>
                <th scope="col" className="px-4 py-3 text-right font-medium">No estoque</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Vendidas</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Vendas finalizadas</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Comissão</th>
              </>
            )}
            <th scope="col" className="px-4 py-3"><span className="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {summaries.map((summary) => (
            <tr
              key={summary.partner.id}
              className={cn(
                "relative transition-colors hover:bg-white/[0.02]",
                selection.selected.has(summary.partner.id) && "bg-electric/[0.06] hover:bg-electric/[0.08]",
              )}
            >
              <td className="py-3 pl-3">
                <SelectCheckbox
                  checked={selection.selected.has(summary.partner.id)}
                  label={`Selecionar ${summary.partner.name}`}
                  onChange={() => selection.toggle(summary.partner.id)}
                />
              </td>
              <td className="py-3 pr-5 pl-1"><PartnerIdentity summary={summary} /></td>
              <td className="px-4 py-3 text-right text-fog tabular-nums">{summary.referredCustomers.length}</td>
              <td className="px-4 py-3 text-right font-semibold text-white tabular-nums">{summary.points}</td>
              {supplier && (
                <>
                  <td className="px-4 py-3 text-right text-fog tabular-nums">{summary.inStock}</td>
                  <td className="px-4 py-3 text-right text-fog tabular-nums">{summary.sold}</td>
                  <td className="px-4 py-3 text-right text-fog tabular-nums">{formatBRL(summary.revenue)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-white tabular-nums">{formatBRL(summary.commission)}</td>
                </>
              )}
              <td className="py-3 pr-3">
                <span className="flex justify-end">
                  <RowTrashButton label={`Apagar ${summary.partner.name}`} onClick={() => onDelete(summary)} />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PartnersCards({ summaries, selection }: ListProps) {
  const supplier = useContext(SupplierColumns);
  return (
    <ul className="grid gap-2.5 lg:hidden">
      {summaries.map((summary) => (
        <li
          key={summary.partner.id}
          className={cn(
            "relative rounded-2xl border border-line bg-surface/60 p-4 active:bg-surface",
            selection.selected.has(summary.partner.id) && "border-electric/50 bg-electric/[0.06]",
          )}
        >
          <div className="flex min-w-0 items-center gap-1">
            <SelectCheckbox
              checked={selection.selected.has(summary.partner.id)}
              label={`Selecionar ${summary.partner.name}`}
              onChange={() => selection.toggle(summary.partner.id)}
              className="-ml-2"
            />
            <PartnerIdentity summary={summary} />
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
            <span className="text-fog">
              {summary.referredCustomers.length} {summary.referredCustomers.length === 1 ? "indicado" : "indicados"} ·{" "}
              {summary.points} {summary.points === 1 ? "ponto" : "pontos"}
              {supplier && ` · ${summary.inStock} no estoque · ${summary.sold} vendidas`}
            </span>
            {supplier && <span className="font-semibold text-white tabular-nums">{formatBRL(summary.commission)}</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Parceiros fornecedores desligados, mas com conta ainda ligada a parceiro: a comissão continua, e o aviso diz isso. */
function LinkedAccountsNotice({ summaries }: { summaries: readonly PartnerSummary[] }) {
  const linked = summaries.reduce((sum, summary) => sum + summary.accounts.length, 0);
  if (linked === 0) return null;
  return (
    <SupplierPartnersOffNotice>
      {linked === 1 ? "1 conta continua ligada" : `${linked} contas continuam ligadas`} a parceiros fornecedores. O recurso está desligado, mas a
      comissão delas segue contando nas vendas finalizadas.
    </SupplierPartnersOffNotice>
  );
}

function PartnersListTab({ storeFeatures }: { storeFeatures: StoreFeaturesState }) {
  const summaries = useAdminQuery(listPartnerSummaries, "admin-partners");
  const [query, setQuery] = useState("");
  const supplier = storeFeatures.features.supplierPartners;
  const data = summaries.status === "success" && storeFeatures.ready ? summaries.data : null;
  const visible = useMemo(() => (data ? data.filter((summary) => matches(summary, query)) : []), [data, query]);
  const pagination = usePagination(visible, { list: "partners", resetKey: query });
  const pageIds = useMemo(() => pagination.pageItems.map((summary) => summary.partner.id), [pagination.pageItems]);
  const selection = useSelection(pageIds);
  const trash = useBulkDelete<PartnerSummary>({
    noun: PARTNER_NOUN,
    remove: (deps, items) => deletePartners(deps, items.map((summary) => summary.partner.id)),
    onDone: () => {
      selection.clear();
      summaries.reload();
    },
  });
  const listProps: ListProps = { summaries: pagination.pageItems, selection, onDelete: (summary) => trash.ask([summary]) };

  return (
    <div className="space-y-6">
      {summaries.status !== "error" && !data && <LoadingBlock />}
      {summaries.status === "error" && <ErrorState message={summaries.error.message} onRetry={summaries.reload} />}
      {data && data.length === 0 && (
        <EmptyState
          title="Nenhum parceiro ainda"
          description={
            supplier
              ? "Cadastre quem te fornece contas e ligue cada conta ao parceiro dela no cadastro da conta."
              : "Cadastre quem indica clientes para a loja. Cada compra paga de um cliente indicado vale ponto para quem indicou."
          }
          action={
            <ButtonLink to="/admin/parceiros/novo">
              <Plus aria-hidden className="size-4" /> Cadastrar parceiro
            </ButtonLink>
          }
        />
      )}
      {data && data.length > 0 && (
        <>
          <dl className={cn("grid grid-cols-2 gap-3", supplier ? "lg:grid-cols-5" : "lg:grid-cols-3")}>
            <Kpi label="Parceiros ativos" value={String(data.filter((summary) => summary.partner.active).length)} />
            <Kpi
              label="Clientes indicados"
              value={String(data.reduce((sum, summary) => sum + summary.referredCustomers.length, 0))}
              hint="Quem citou um parceiro no “quem indicou”"
            />
            <Kpi
              label="Pontos por indicação"
              value={String(data.reduce((sum, summary) => sum + summary.points, 0))}
              hint={`1 ponto por compra paga de cliente indicado; a cada ${REFERRAL_PAYOUT_POINTS}, um pagamento`}
            />
            {supplier && (
              <>
                <Kpi label="Contas de parceiros no estoque" value={String(data.reduce((sum, summary) => sum + summary.inStock, 0))} />
                <Kpi label="Comissão total" value={formatBRL(data.reduce((sum, summary) => sum + summary.commission, 0))} hint="Sobre todas as vendas finalizadas" />
              </>
            )}
          </dl>
          {!supplier && <LinkedAccountsNotice summaries={data} />}
          <ReferralPayoutAlerts summaries={data} onPaid={summaries.reload} />
          <SearchInput label="Buscar parceiro" placeholder="Buscar por nome, Instagram ou WhatsApp" value={query} onChange={setQuery} />
          {visible.length === 0 ? (
            <EmptyState title="Ninguém encontrado" description="Confira o nome ou o número digitado." />
          ) : (
            <div ref={pagination.anchorRef} className="scroll-mt-24 space-y-6">
              <MobileSelectAll selection={selection} total={pagination.pageItems.length} />
              <PartnersTable {...listProps} />
              <PartnersCards {...listProps} />
              <Pagination pagination={pagination} noun={PARTNER_NOUN} />
            </div>
          )}
        </>
      )}
      <SelectionBar
        selection={selection}
        noun={PARTNER_NOUN}
        onDelete={() => trash.ask(pagination.pageItems.filter((summary) => selection.selected.has(summary.partner.id)))}
      />
      <DeleteDialog
        open={trash.open}
        count={trash.pending.length}
        noun={PARTNER_NOUN}
        singleName={trash.pending.length === 1 ? (trash.pending[0]?.partner.name ?? null) : null}
        busy={trash.busy}
        onConfirm={() => void trash.confirm()}
        onClose={trash.cancel}
        consequence={supplier || trash.pending.some((summary) => summary.accounts.length > 0) ? DELETE_CONSEQUENCE : REFERRAL_DELETE_CONSEQUENCE}
      />
      {selection.selectedIds.length === 0 && <Fab to="/admin/parceiros/novo" label="Novo fornecedor" />}
    </div>
  );
}

const TAB_DESCRIPTION: Record<PartnersTab, string> = {
  parceiros: "Quem fornece contas para a loja. A comissão é calculada sobre as vendas finalizadas das contas de cada um.",
  afiliados: "Quem divulga as contas com link, cupom ou pelo nome no “Quem indicou?”. A comissão nasce na venda paga e libera quando a garantia acaba.",
  indicacoes: "Vendas em que o cliente escreveu o nome de um afiliado em “Quem indicou?” no checkout. Confira e aprove a comissão de uma vez.",
  pagamentos: "Comissão liberada (garantia acabou) já pode ser paga, sem esperar juntar vendas. Faça o Pix e marque \"Paguei\": o afiliado vê no painel na hora.",
  brindes: "Brindes para os afiliados. Eles tocam em Receber no painel e o pedido aparece aqui para você entregar.",
  programa: "Regras do programa de afiliados: comissão padrão, regras por tipo de conta, prazo do link, textos e os termos que o afiliado aceita.",
  mural: "Recados que aparecem no painel de todo afiliado aprovado.",
};

/** Parceiros do programa antigo de pontos, para convidar como afiliados. Com fornecedores ligados, eles ficam na aba deles. */
function useOldReferralPartners(enabled: boolean): Partner[] {
  const partners = useAdminQuery(listPartnerSummaries, "admin-partners");
  if (!enabled || partners.status !== "success") return [];
  return partners.data.map((summary) => summary.partner);
}

export default function PartnersPage() {
  const storeFeatures = useStoreFeatures();
  const supplier = storeFeatures.features.supplierPartners;
  const [tab, setTab] = usePartnersTab(supplier || !storeFeatures.ready);
  const oldPartners = useOldReferralPartners(storeFeatures.ready && !supplier);
  const board = useAdminQuery(loadAffiliatesBoard, "admin-affiliates");
  const referrals = useAdminQuery(loadReferralMatches, "admin-referral-matches");
  const summaries = board.status === "success" ? board.data.summaries : [];
  const badges = {
    afiliados: summaries.filter((summary) => summary.affiliate.status === "pending").length,
    indicacoes: referrals.status === "success" ? referrals.data.pending : 0,
    pagamentos: summaries.filter((summary) => summary.payout.readyAmount > 0).length,
  };
  const affiliateTab = tab === "afiliados" || tab === "programa" || tab === "pagamentos";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Afiliados"
        description={TAB_DESCRIPTION[tab]}
        action={
          tab === "parceiros" ? (
            <ButtonLink to="/admin/parceiros/novo" className="max-md:hidden">
              <Plus aria-hidden className="size-4" /> Novo fornecedor
            </ButtonLink>
          ) : undefined
        }
      />
      <PartnersTabBar tab={tab} onChange={setTab} badges={badges} suppliers={supplier} />
      {tab === "parceiros" && (
        <SupplierColumns.Provider value={supplier}>
          <PartnersListTab storeFeatures={storeFeatures} />
        </SupplierColumns.Provider>
      )}
      {tab === "mural" && <AffiliateMuralTab />}
      {affiliateTab && board.status === "loading" && <LoadingBlock />}
      {affiliateTab && board.status === "error" && <ErrorState message={board.error.message} onRetry={board.reload} />}
      {tab === "afiliados" && board.status === "success" && (
        <AffiliatesTab board={board.data} oldPartners={oldPartners} onReload={board.reload} onOpenProgram={() => setTab("programa")} />
      )}
      {tab === "indicacoes" && referrals.status === "loading" && <LoadingBlock label="Carregando indicações" />}
      {tab === "indicacoes" && referrals.status === "error" && <ErrorState message={referrals.error.message} onRetry={referrals.reload} />}
      {tab === "indicacoes" && referrals.status === "success" && (
        <ReferralMatchesTab
          board={referrals.data}
          onChanged={() => {
            referrals.reload();
            board.reload();
          }}
        />
      )}
      {tab === "pagamentos" && board.status === "success" && <AffiliatePayoutsTab board={board.data} onReload={board.reload} />}
      {tab === "brindes" && <AffiliateGiftsTab />}
      {tab === "programa" && board.status === "success" && <AffiliateProgramTab program={board.data.program} onSaved={board.reload} />}
    </div>
  );
}