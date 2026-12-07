import { formatBRL } from "@/domain/money";
import { isRefunded, isRefundedToCredit, isReservationExpired, refundedAmountOf, type Order, type OrderStatus } from "@/domain/order";
import { cn } from "@/ui/lib/cn";

const TONE = {
  reserved: "border-amber-300/40 bg-amber-300/10 text-amber-200",
  sold: "border-emerald-400/35 bg-emerald-400/10 text-emerald-300",
  canceled: "border-red-400/40 bg-red-500/10 text-red-300",
  refunded: "border-sky-300/40 bg-sky-300/10 text-sky-200",
} as const;

const STATUS_VIEW: Record<OrderStatus, { label: string; className: string }> = {
  awaiting_payment: { label: "Aguardando pagamento", className: TONE.reserved },
  paid: { label: "Pago, falta entregar", className: TONE.sold },
  delivered: { label: "Entregue", className: TONE.sold },
  canceled: { label: "Cancelado", className: TONE.canceled },
};

/** Venda paga ou entregue que o Jota reembolsou aparece como "Reembolsado" ou "Virou saldo", com o valor. */
function viewOf(order: Order): { label: string; className: string } {
  if (isReservationExpired(order)) return { label: "Reserva vencida", className: TONE.reserved };
  if (isRefunded(order) && order.status !== "canceled") {
    const label = isRefundedToCredit(order) ? "Virou saldo" : "Reembolsado";
    return { label: `${label} · ${formatBRL(refundedAmountOf(order))}`, className: TONE.refunded };
  }
  return STATUS_VIEW[order.status];
}

export function OrderStatusBadge({ order }: { order: Order }) {
  const view = viewOf(order);
  return (
    <span className={cn("inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums", view.className)}>
      {view.label}
    </span>
  );
}
