import { BellRing, CalendarClock, CircleCheck, Gift, Handshake, LifeBuoy, PackageCheck, TriangleAlert, Wallet, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import type { Dashboard } from "@/domain/dashboard";
import type { PeriodScope } from "@/domain/dashboard-period";
import { formatBRL } from "@/domain/money";
import { REFERRAL_PAYOUT_POINTS } from "@/domain/referral";
import { STOCK_CATEGORY_LABEL } from "@/domain/stock";
import { STOCK_ALERTS_PATH } from "../navigation";
import { ToneIcon, type Tone } from "./StatCard";

interface Pending {
  to: string;
  icon: LucideIcon;
  tone: Tone;
  value: string;
  /** Texto depois do número, já no singular ou no plural. */
  label: string;
}

const choose = (count: number, one: string, many: string) => (count === 1 ? one : many);

function pendingOf(dashboard: Dashboard, scope: PeriodScope, supportPending: number, referralPoints: boolean): Pending[] {
  const { awaitingPayment, awaitingDelivery, followUpsDue, commissionInPeriod, partnersToPay, lowStock, stockAlertsReady } = dashboard;
  const items: (Pending & { show: boolean })[] = [
    {
      show: supportPending > 0,
      to: "/admin/suporte",
      icon: LifeBuoy,
      tone: "pink",
      value: String(supportPending),
      label: choose(supportPending, "pendência no Suporte esperando você", "pendências no Suporte esperando você"),
    },
    {
      show: awaitingPayment > 0,
      to: "/admin/pedidos",
      icon: Wallet,
      tone: "amber",
      value: String(awaitingPayment),
      label: choose(awaitingPayment, "pedido aguardando pagamento", "pedidos aguardando pagamento"),
    },
    {
      show: awaitingDelivery > 0,
      to: "/admin/pedidos",
      icon: PackageCheck,
      tone: "electric",
      value: String(awaitingDelivery),
      label: choose(awaitingDelivery, "pedido pago para entregar", "pedidos pagos para entregar"),
    },
    {
      show: referralPoints && partnersToPay > 0,
      to: "/admin/parceiros",
      icon: Gift,
      tone: "emerald",
      value: String(partnersToPay),
      label: choose(partnersToPay, `parceiro completou ${REFERRAL_PAYOUT_POINTS} pontos e espera o pagamento`, `parceiros completaram ${REFERRAL_PAYOUT_POINTS} pontos e esperam o pagamento`),
    },
    {
      show: stockAlertsReady > 0,
      to: STOCK_ALERTS_PATH,
      icon: BellRing,
      tone: "emerald",
      value: String(stockAlertsReady),
      label: choose(stockAlertsReady, "pessoa da lista de espera já pode ser avisada: chegou o tipo de conta que ela pediu", "pessoas da lista de espera já podem ser avisadas: chegou o tipo de conta que elas pediram"),
    },
    {
      show: lowStock.length > 0,
      to: "/admin/contas",
      icon: TriangleAlert,
      tone: "amber",
      value: String(lowStock.length),
      label: `${choose(lowStock.length, "tipo de conta acabando", "tipos de conta acabando")}: ${lowStock
        .map((count) => `${STOCK_CATEGORY_LABEL[count.category]} (${count.available})`)
        .join(", ")}`,
    },
    {
      show: followUpsDue > 0,
      to: "/admin/crm",
      icon: CalendarClock,
      tone: "pink",
      value: String(followUpsDue),
      label: choose(followUpsDue, "retorno do CRM para hoje ou atrasado", "retornos do CRM para hoje ou atrasados"),
    },
    {
      show: commissionInPeriod > 0,
      to: "/admin/parceiros",
      icon: Handshake,
      tone: "emerald",
      value: formatBRL(commissionInPeriod),
      label: `de comissão de parceiros ${scope.in}`,
    },
  ];
  return items.filter((item) => item.show);
}

/** O que está esperando o Jota agir, logo no topo. */
function PendingContent({ item }: { item: Pending }) {
  return (
    <>
      <ToneIcon icon={item.icon} tone={item.tone} />
      <span className="text-sm leading-snug text-fog group-hover:text-white">
        <strong className="font-display font-semibold text-white tabular-nums">{item.value}</strong> {item.label}
      </span>
    </>
  );
}

interface PendingStripProps {
  dashboard: Dashboard;
  scope: PeriodScope;
  linked?: boolean;
  /** Chamados do Suporte aguardando o Jota (a mesma bolinha do menu). */
  supportPending?: number;
  /**
   * Aviso de pontos por indicação do programa antigo. Sem fornecedores ele virou Afiliados, que paga pela aba
   * Pagamentos: o aviso some para o Jota não pagar a mesma venda duas vezes.
   */
  referralPoints?: boolean;
}

/** `linked` falso: a desenvolvedora vê os avisos como o Jota vê, sem entrar nas telas da loja. */
export function PendingStrip({ dashboard, scope, linked = true, supportPending = 0, referralPoints = false }: PendingStripProps) {
  const pending = pendingOf(dashboard, scope, supportPending, referralPoints);
  if (pending.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.05] px-4 py-3 text-sm text-fog">
        <CircleCheck aria-hidden className="size-4 text-emerald-300" /> Tudo em dia: nenhum pedido, retorno ou pendência esperando por você.
      </p>
    );
  }
  return (
    <ul aria-label="Precisa de você" className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
      {pending.map((item) => (
        <li key={item.label}>
          {linked ? (
            <Link
              to={item.to}
              className="group flex h-full items-center gap-3 rounded-2xl border border-line bg-surface/70 px-4 py-3 transition-colors hover:border-line-strong hover:bg-surface"
            >
              <PendingContent item={item} />
            </Link>
          ) : (
            <div className="flex h-full items-center gap-3 rounded-2xl border border-line bg-surface/70 px-4 py-3">
              <PendingContent item={item} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
