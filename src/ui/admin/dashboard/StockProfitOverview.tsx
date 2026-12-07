import { CircleDollarSign, Info } from "lucide-react";
import { formatBRL } from "@/domain/money";
import { STOCK_CATEGORY_LABEL } from "@/domain/stock";
import type { CategoryProfit, StockProfit, StockProfitReport } from "@/domain/stock-profit";
import { cn } from "@/ui/lib/cn";
import { ToneIcon } from "./StatCard";

const accountsLabel = (count: number) => `${count} ${count === 1 ? "conta" : "contas"}`;

/** Gastos e parte do parceiro juntos: o que sai do preço antes de virar lucro. */
const deductionsOf = (item: StockProfit) => item.cost + item.partnerShare;

function ProfitValue({ value, className }: { value: number; className?: string }) {
  return <span className={cn("tabular-nums", value < 0 ? "text-alert" : "text-emerald-300", className)}>{formatBRL(value)}</span>;
}

function CategoryRow({ item }: { item: CategoryProfit }) {
  return (
    <tr className="border-t border-line">
      <th scope="row" className="py-3 pr-3 text-left font-medium text-white">
        {STOCK_CATEGORY_LABEL[item.category]}
        <span className="block text-xs font-normal text-mist">{accountsLabel(item.accounts)}</span>
      </th>
      <td className="py-3 pr-3 text-right text-fog tabular-nums">{formatBRL(item.revenue)}</td>
      <td className="py-3 pr-3 text-right text-mist tabular-nums">{deductionsOf(item) > 0 ? `− ${formatBRL(deductionsOf(item))}` : "—"}</td>
      <td className="py-3 text-right font-semibold">
        <ProfitValue value={item.profit} />
      </td>
    </tr>
  );
}

function CategoryCard({ item }: { item: CategoryProfit }) {
  return (
    <li className="rounded-2xl border border-line bg-ink/50 p-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-medium text-white">{STOCK_CATEGORY_LABEL[item.category]}</p>
        <ProfitValue value={item.profit} className="font-display text-lg font-semibold" />
      </div>
      <p className="mt-1 text-xs text-mist">
        {accountsLabel(item.accounts)} · vende por {formatBRL(item.revenue)}
        {deductionsOf(item) > 0 && ` · custos ${formatBRL(deductionsOf(item))}`}
      </p>
    </li>
  );
}

function MissingCostNotice({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <p className="mt-4 flex gap-2 rounded-xl border border-line bg-white/[0.03] px-3.5 py-2.5 text-xs leading-relaxed text-mist">
      <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      {count === 1 ? "1 conta está" : `${count} contas estão`} sem custo lançado e conta{count === 1 ? "" : "m"} o preço inteiro como lucro. Lance quanto
      pagou em Gastos da conta, na ficha dela, para o número ficar certo.
    </p>
  );
}

interface StockProfitOverviewProps {
  report: StockProfitReport;
  /** Parceiros fornecedores ligados em Configurações. Desligados, a parte deles só é citada se ainda houver. */
  supplierPartners: boolean;
}

/** Quanto sobra para a loja se vender tudo o que está no estoque pelo preço de hoje, por tipo de conta. */
export function StockProfitOverview({ report, supplierPartners }: StockProfitOverviewProps) {
  const { total, categories } = report;
  const mentionsPartners = supplierPartners || total.partnerShare > 0;
  return (
    <div className="rounded-3xl border border-line bg-surface/60 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ToneIcon icon={CircleDollarSign} tone="emerald" className="size-11 rounded-2xl" />
          <div>
            <p className="text-xs text-mist">Lucro se vender tudo</p>
            <p className="font-display text-2xl leading-tight font-semibold sm:text-3xl">
              <ProfitValue value={total.profit} />
            </p>
          </div>
        </div>
        <p className="max-w-sm text-xs leading-relaxed text-mist">
          {accountsLabel(total.accounts)} no estoque (ativas e reservadas) vendem por{" "}
          <span className="text-fog tabular-nums">{formatBRL(total.revenue)}</span>. Já tira o que você gastou em cada conta
          {mentionsPartners && " e a parte dos parceiros"}.
        </p>
      </div>

      {categories.length === 0 ? (
        <p className="mt-5 text-sm text-mist">Nenhuma conta no estoque agora.</p>
      ) : (
        <>
          <ul className="mt-5 grid gap-2.5 sm:hidden">
            {categories.map((item) => (
              <CategoryCard key={item.category} item={item} />
            ))}
          </ul>
          <table className="mt-5 hidden w-full text-sm sm:table">
            <caption className="sr-only">Lucro previsto por tipo de conta</caption>
            <thead>
              <tr className="text-xs text-mist">
                <th scope="col" className="pb-2 text-left font-medium">Tipo</th>
                <th scope="col" className="pb-2 pr-3 text-right font-medium">Vende por</th>
                <th scope="col" className="pb-2 pr-3 text-right font-medium">Custos</th>
                <th scope="col" className="pb-2 text-right font-medium">Lucro</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((item) => (
                <CategoryRow key={item.category} item={item} />
              ))}
            </tbody>
          </table>
        </>
      )}
      <MissingCostNotice count={total.withoutCost} />
    </div>
  );
}
