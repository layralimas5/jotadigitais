import { CheckCircle2, UserX } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  approveReferralMatches,
  dismissReferralMatch,
  type ReferralMatchBoard,
  type ReferralMatchGroup,
  type ReferralMatchSale,
} from "@/application/referral-match-use-cases";
import { formatBRL, type Cents } from "@/domain/money";
import { REFERRAL_MATCH_HINT, REFERRAL_MATCH_LABEL, type ReferralMatchStrength } from "@/domain/referral-match";
import { Button } from "@/ui/components/Button";
import { EmptyState } from "@/ui/components/StateViews";
import { cn } from "@/ui/lib/cn";
import { InlineError } from "../components/AdminUi";
import { SelectCheckbox } from "../components/BulkSelection";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { PersonAvatar } from "../components/PersonAvatar";
import { useMutation } from "../hooks";
import { useToast } from "../toast";
import { affiliatePath } from "./AffiliatesTab";

const saleDay = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const salesLabel = (count: number) => plural(count, "venda", "vendas");

const STRENGTH_STYLE: Record<ReferralMatchStrength, string> = {
  strong: "border-emerald-400/35 bg-emerald-400/10 text-emerald-200",
  medium: "border-amber-300/35 bg-amber-300/10 text-amber-100",
  ambiguous: "border-orange-400/40 bg-orange-400/10 text-orange-100",
};

/** Venda marcada para qual afiliado. Sem entrada: vale o padrão (marcada só quando o nome é igual). */
type Choices = ReadonlyMap<string, string | null>;

function StrengthBadge({ strength }: { strength: ReferralMatchStrength }) {
  return (
    <span title={REFERRAL_MATCH_HINT[strength]} className={cn("inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium", STRENGTH_STYLE[strength])}>
      {REFERRAL_MATCH_LABEL[strength]}
    </span>
  );
}

/** O que o cliente escreveu, em destaque e com aspas, do jeito que veio. */
function TypedReferral({ text }: { text: string }) {
  return (
    <mark className="rounded-md bg-electric/15 px-1.5 py-0.5 font-medium break-words text-electric-soft">
      <span className="sr-only">Escreveu em quem indicou: </span>“{text}”
    </mark>
  );
}

const accountsOf = (sale: ReferralMatchSale) => sale.orders.map((order) => order.accountHandle).join(", ");

interface SaleRowProps {
  sale: ReferralMatchSale;
  affiliateName: string;
  checked: boolean;
  onToggle: () => void;
  onDismiss: () => void;
}

function SaleRow({ sale, affiliateName, checked, onToggle, onDismiss }: SaleRowProps) {
  const cart = sale.orders.length > 1;
  return (
    <li className={cn("flex gap-2 px-3 py-3 sm:px-4", checked && "bg-electric/[0.06]")}>
      <SelectCheckbox checked={checked} label={`Aprovar a venda ${sale.code} de ${sale.customerName} para ${affiliateName}`} onChange={onToggle} className="-mt-1" />
      <div className="grid min-w-0 flex-1 gap-x-4 gap-y-1.5 text-sm lg:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto] lg:items-center">
        <p className="text-xs text-mist tabular-nums lg:text-sm">
          <time dateTime={sale.createdAt}>{saleDay.format(new Date(sale.createdAt))}</time>
          <span className="lg:hidden"> · {sale.code}</span>
        </p>
        <p className="min-w-0">
          <span className="block truncate font-semibold text-white">{sale.customerName}</span>
          <span className="hidden text-xs text-mist lg:block">{sale.code}</span>
        </p>
        <p className="min-w-0">
          <TypedReferral text={sale.referredBy} />
        </p>
        <p className="min-w-0 text-xs text-fog lg:text-sm">
          <span className="block truncate" title={accountsOf(sale)}>
            {cart ? `Carrinho: ${accountsOf(sale)}` : accountsOf(sale)}
          </span>
          <span className="text-mist">
            {formatBRL(sale.total)} · comissão <strong className="font-semibold text-white">{formatBRL(sale.commission)}</strong>
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          <StrengthBadge strength={sale.strength} />
          <Button variant="ghost" onClick={onDismiss} className="h-8 px-3 text-xs" aria-label={`Não é dela/dele: tirar a venda ${sale.code} de ${affiliateName} da lista`}>
            <UserX aria-hidden className="size-3.5" /> Não é dela/dele
          </Button>
        </div>
      </div>
    </li>
  );
}

interface GroupProps {
  group: ReferralMatchGroup;
  isChosen: (sale: ReferralMatchSale) => boolean;
  onToggle: (sale: ReferralMatchSale) => void;
  onToggleAll: (group: ReferralMatchGroup, select: boolean) => void;
  onDismiss: (sale: ReferralMatchSale, affiliateName: string) => void;
}

function ReferralGroup({ group, isChosen, onToggle, onToggleAll, onDismiss }: GroupProps) {
  const { affiliate, sales } = group;
  const chosen = sales.filter(isChosen).length;
  const headingId = `indicacoes-${affiliate.id}`;
  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-3xl border border-line bg-surface/50">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-3 py-3 sm:px-4">
        <SelectCheckbox
          checked={chosen === sales.length}
          mixed={chosen > 0 && chosen < sales.length}
          label={`Marcar todas as vendas de ${affiliate.name}`}
          onChange={() => onToggleAll(group, chosen < sales.length)}
          className="-mr-1"
        />
        <PersonAvatar name={affiliate.name} />
        <div className="min-w-0 flex-1">
          <h3 id={headingId} className="truncate font-semibold text-white">
            <Link to={affiliatePath(affiliate.id)} className="hover:underline focus-visible:underline">
              {affiliate.name}
            </Link>
          </h3>
          <p className="text-xs text-mist">
            Código {affiliate.code} · {salesLabel(sales.length)} · {formatBRL(group.commission)} em comissão
          </p>
        </div>
      </header>
      <ul className="divide-y divide-line">
        {sales.map((sale) => (
          <SaleRow
            key={sale.code}
            sale={sale}
            affiliateName={affiliate.name}
            checked={isChosen(sale)}
            onToggle={() => onToggle(sale)}
            onDismiss={() => onDismiss(sale, affiliate.name)}
          />
        ))}
      </ul>
    </section>
  );
}

interface SalePick {
  affiliateId: string;
  sale: ReferralMatchSale;
}

/** Venda "nome igual" já vem marcada; o resto o Jota marca se quiser. */
function defaultChoices(board: ReferralMatchBoard): Map<string, string> {
  const defaults = new Map<string, string>();
  for (const group of board.groups) {
    for (const sale of group.sales) if (sale.strength === "strong") defaults.set(sale.code, group.affiliate.id);
  }
  return defaults;
}

/** Marcação das vendas: cada venda vai para um afiliado só (marcar em outro grupo desmarca no anterior). */
function useReferralChoices(board: ReferralMatchBoard) {
  const [choices, setChoices] = useState<Choices>(new Map());
  const defaults = useMemo(() => defaultChoices(board), [board]);
  const choiceOf = (saleCode: string) => (choices.has(saleCode) ? (choices.get(saleCode) ?? null) : (defaults.get(saleCode) ?? null));

  const set = (entries: [string, string | null][]) => setChoices((current) => new Map([...current, ...entries]));
  const toggle = (affiliateId: string, sale: ReferralMatchSale) => set([[sale.code, choiceOf(sale.code) === affiliateId ? null : affiliateId]]);
  const toggleAll = (group: ReferralMatchGroup, select: boolean) =>
    set(group.sales.map((sale): [string, string | null] => [sale.code, select ? group.affiliate.id : choiceOf(sale.code) === group.affiliate.id ? null : choiceOf(sale.code)]));

  const picks: SalePick[] = board.groups.flatMap((group) =>
    group.sales.filter((sale) => choiceOf(sale.code) === group.affiliate.id).map((sale) => ({ affiliateId: group.affiliate.id, sale })),
  );
  return { choiceOf, toggle, toggleAll, picks, reset: () => setChoices(new Map()) };
}

const batchesOf = (picks: readonly SalePick[]) => {
  const byAffiliate = new Map<string, string[]>();
  for (const pick of picks) byAffiliate.set(pick.affiliateId, [...(byAffiliate.get(pick.affiliateId) ?? []), pick.sale.code]);
  return [...byAffiliate.entries()].map(([affiliateId, saleCodes]) => ({ affiliateId, saleCodes }));
};

function approvedMessage(created: number, skipped: number): string {
  const head = created === 0 ? "Nenhuma comissão nova foi criada." : `${plural(created, "comissão criada", "comissões criadas")}.`;
  if (skipped === 0) return head;
  const left = skipped === 1 ? "1 venda ficou de fora (já tinha afiliado ou foi cancelada)." : `${skipped} vendas ficaram de fora (já tinham afiliado ou foram canceladas).`;
  return `${head} ${left}`;
}

interface DismissTarget {
  sale: ReferralMatchSale;
  affiliateName: string;
}

/** Aba Parceiros > Indicações para conferir: vendas em que o cliente escreveu o nome de um afiliado em "Quem indicou?". */
export function ReferralMatchesTab({ board, onChanged }: { board: ReferralMatchBoard; onChanged: () => void }) {
  const toast = useToast();
  const { choiceOf, toggle, toggleAll, picks, reset } = useReferralChoices(board);
  const [confirming, setConfirming] = useState(false);
  const [dismissing, setDismissing] = useState<DismissTarget | null>(null);
  const approve = useMutation(approveReferralMatches);
  const dismiss = useMutation(async (deps, saleCode: string) => {
    await dismissReferralMatch(deps, saleCode);
    return true;
  });
  const total: Cents = picks.reduce((sum, pick) => sum + pick.sale.commission, 0);
  const affiliatesInPicks = new Set(picks.map((pick) => pick.affiliateId)).size;

  const confirmApprove = async () => {
    const result = await approve.run(batchesOf(picks));
    setConfirming(false);
    if (!result) return;
    toast.show(approvedMessage(result.created, result.skipped));
    reset();
    onChanged();
  };

  const confirmDismiss = async () => {
    if (!dismissing) return;
    const done = await dismiss.run(dismissing.sale.code);
    if (!done) {
      toast.show("Não deu para tirar a venda da lista agora. Tente de novo.", "error");
      return;
    }
    toast.show(`Venda ${dismissing.sale.code} tirada da lista.`);
    setDismissing(null);
    onChanged();
  };

  if (board.groups.length === 0) {
    return (
      <EmptyState
        title="Nenhuma indicação para conferir"
        description="Quando o cliente escreve certo o nome do afiliado em “Quem indicou?”, a comissão entra sozinha. Aqui só aparecem as vendas em que o nome veio com erro ou serve para mais de uma pessoa."
      />
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-mist">
        Nome escrito certo em “Quem indicou?” já vira comissão sozinho. Estas vendas ficaram para você conferir: o nome veio com erro, serve para
        mais de uma pessoa ou a compra é de antes dessa regra. Tire as que não são do afiliado e aprove de uma vez.
      </p>
      {approve.error && <InlineError message={approve.error.message} />}
      {dismiss.error && <InlineError message={dismiss.error.message} />}
      <div className="space-y-4">
        {board.groups.map((group) => (
          <ReferralGroup
            key={group.affiliate.id}
            group={group}
            isChosen={(sale) => choiceOf(sale.code) === group.affiliate.id}
            onToggle={(sale) => toggle(group.affiliate.id, sale)}
            onToggleAll={toggleAll}
            onDismiss={(sale, affiliateName) => setDismissing({ sale, affiliateName })}
          />
        ))}
      </div>
      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 flex flex-col gap-3 rounded-3xl border border-line-strong bg-black/90 p-3 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:p-4 md:bottom-4">
        <p className="text-sm text-fog" aria-live="polite">
          {picks.length === 0 ? (
            "Nenhuma venda marcada."
          ) : (
            <>
              <strong className="text-white">{salesLabel(picks.length)}</strong> marcada{picks.length === 1 ? "" : "s"} ·{" "}
              <strong className="text-white tabular-nums">{formatBRL(total)}</strong> em comissão
            </>
          )}
        </p>
        <Button onClick={() => setConfirming(true)} disabled={picks.length === 0 || approve.pending} className="w-full sm:w-auto">
          <CheckCircle2 aria-hidden className="size-4" /> Aprovar selecionadas ({picks.length})
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        tone="positive"
        title={`Aprovar ${salesLabel(picks.length)}?`}
        description={
          <>
            Cada venda vira comissão de indicação para o afiliado marcado
            {affiliatesInPicks > 1 ? ` (${plural(affiliatesInPicks, "afiliado", "afiliados")})` : ""}, no total de{" "}
            <strong className="text-white">{formatBRL(total)}</strong>. A comissão segue as regras de cada afiliado e libera quando a garantia acaba.
          </>
        }
        confirmLabel="Aprovar"
        pending={approve.pending}
        onConfirm={() => void confirmApprove()}
        onClose={() => setConfirming(false)}
      />
      <ConfirmDialog
        open={dismissing !== null}
        title="Tirar esta venda da lista?"
        description={
          dismissing && (
            <>
              A venda {dismissing.sale.code} de {dismissing.sale.customerName} (“{dismissing.sale.referredBy}”) sai das indicações para conferir e não volta. Ela
              continua sem afiliado; se precisar, atribua depois pela ficha do afiliado.
            </>
          )
        }
        confirmLabel={`Não é de ${dismissing?.affiliateName ?? "quem aparece"}`}
        pending={dismiss.pending}
        onConfirm={() => void confirmDismiss()}
        onClose={() => setDismissing(null)}
      />
    </div>
  );
}
