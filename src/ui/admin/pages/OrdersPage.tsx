import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ArrowRight, Ban, CalendarClock, CreditCard, Mail, MessageCircle, QrCode, ShoppingBag, Undo2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { changeOrderStatus, confirmPixPayment, loadOrdersBoard, markOrderRefunded } from "@/application/admin-use-cases";
import { dashboardRangeOf, type DashboardPeriod } from "@/domain/dashboard-period";
import type { MessageTemplates } from "@/domain/message-template";
import { matchesOrderFilters, ORDER_SORT_LABEL, sortOrders, type OrderSort, type PaymentFilter } from "@/domain/order-filters";
import { formatBRL } from "@/domain/money";
import {
  BAN_RESOLUTION_LABEL,
  canRefund,
  canReportBan,
  isBanned,
  isCartLead,
  isRefunded,
  isRefundedToCredit,
  needsRefund,
  nextStatusesOf,
  paidAmountOf,
  refundedAmountOf,
  type DeliveryTarget,
  type Order,
  type OrderStatus,
} from "@/domain/order";
import { paymentPartLabel, PAYMENT_PLANS, PAYMENT_PLAN_LABEL, type OrderPayment } from "@/domain/payment";
import { formatPreorderDeadline, isAwaitingStock, isPreorderOverdue, preorderTitle } from "@/domain/preorder";
import { PLATFORM_LABEL } from "@/domain/platform";
import { ORDER_STAGES, ORDER_STAGE_LABEL, deliveredAtOf, matchesOrderQuery, orderStageOf, type OrderStage } from "@/domain/sale";
import { Button } from "@/ui/components/Button";
import { PlatformGlyph } from "@/ui/components/PlatformGlyph";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { cn } from "@/ui/lib/cn";
import { SendAccessButton } from "../accounts/SendAccessButton";
import { InlineError, LoadingBlock, PageHeader } from "../components/AdminUi";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { FilterSelect, type FilterOption } from "../components/FilterSelect";
import { Pagination } from "../components/Pagination";
import { DashboardPeriodPicker } from "../dashboard/DashboardPeriodPicker";
import { useDashboardPeriod } from "../dashboard/useDashboardPeriod";
import { OrderStatusBadge } from "../components/OrderStatusBadge";
import { SearchInput } from "../components/SearchInput";
import { WarrantyBadge } from "../components/WarrantyBadge";
import { useViewAccess } from "../admin-view";
import { useAdminQuery, useMessageTemplates, useMutation } from "../hooks";
import { PIX_CONFIRMED_EVENT } from "../PixReconciler";
import { formatDate } from "../lib/dates";
import type { Noun } from "../lib/use-bulk-delete";
import { usePagination } from "../lib/use-pagination";
import { orderMessage } from "../lib/messages";
import { canOpen, FINALIZED_PATH } from "../navigation";
import { creditWhatsappUrlOf } from "../orders/credit-message";
import { BanAccountDialog, type BanOutcome } from "../orders/BanAccountDialog";
import { DeliveryDialog } from "../delivery/DeliveryDialog";
import { RefundOrderDialog, type RefundOutcome } from "../orders/RefundOrderDialog";
import { WhatsAppContactLink } from "../whatsapp/WhatsAppContactLink";
import { useToast } from "../toast";

type Tab = OrderStage | "all" | "banned";

const ORDER_NOUN: Noun = { one: "pedido", many: "pedidos", feminine: false };

/** Sem período na URL, Pedidos mostra tudo, como antes. */
const ALL_TIME: DashboardPeriod = { kind: "preset", preset: "all" };

const PAYMENT_OPTIONS: readonly FilterOption<PaymentFilter>[] = [
  { value: "all", label: "Todas as formas" },
  ...PAYMENT_PLANS.map((plan) => ({ value: plan, label: PAYMENT_PLAN_LABEL[plan] })),
];

const SORT_OPTIONS: readonly FilterOption<OrderSort>[] = (Object.keys(ORDER_SORT_LABEL) as OrderSort[]).map((sort) => ({
  value: sort,
  label: ORDER_SORT_LABEL[sort],
}));

const TABS: readonly { id: Tab; label: string }[] = [
  ...ORDER_STAGES.map((stage) => ({ id: stage, label: ORDER_STAGE_LABEL[stage] })),
  { id: "banned", label: "Banidas" },
  { id: "all", label: "Todos" },
];

/** "Banidas" junta as vendas com "Conta banida", de qualquer etapa; as outras abas seguem a etapa do pedido. */
const inTab = (tab: Tab, order: Order, stage: OrderStage) => (tab === "banned" ? isBanned(order) : tab === "all" || stage === tab);

const EMPTY_TITLE: Record<Tab, string> = {
  pending: "Nenhum pedido pendente",
  delivered: "Nenhuma conta entregue em garantia",
  finalized: "Nenhuma venda finalizada",
  canceled: "Nenhum pedido cancelado",
  banned: "Nenhuma conta banida",
  all: "Nenhum pedido ainda",
};

const ACTION_LABEL: Record<OrderStatus, string> = {
  awaiting_payment: "",
  paid: "Confirmar pagamento",
  delivered: "Marcar como entregue",
  canceled: "Cancelar pedido",
};


const DONE_MESSAGE: Record<OrderStatus, string> = {
  awaiting_payment: "",
  paid: "Pagamento confirmado. A conta segue reservada.",
  delivered: "Pedido entregue. Ele está agora em Finalizados.",
  canceled: "Pedido cancelado. A conta voltou para a vitrine.",
};

const dateTime = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

const PART_STATUS_LABEL: Record<OrderPayment["status"], string> = { pending: "Aguardando", paid: "Pago", canceled: "Cancelado" };
const PART_STATUS_TONE: Record<OrderPayment["status"], string> = {
  pending: "text-amber-200",
  paid: "text-emerald-300",
  canceled: "text-mist",
};

/** Dados para achar a venda na InfinitePay ou no extrato do C6 e provar o pagamento se o cliente contestar. */
function PaymentProof({ payment }: { payment: OrderPayment }) {
  const { card, pix } = payment;
  const details = [
    payment.paidAt ? `Pago em ${dateTime.format(new Date(payment.paidAt))}` : null,
    card ? `Transação ${card.transactionNsu}` : null,
    payment.requestedInstallments && payment.requestedInstallments !== card?.installments
      ? `Escolheu ${payment.requestedInstallments}x no site`
      : null,
    card?.installments ? `${card.installments}x` : null,
    card?.paidAmount && card.paidAmount !== payment.amount ? `Cobrado ${formatBRL(card.paidAmount)} (com juros)` : null,
    pix ? "Pago via Pix (C6, confirmado sozinho)" : null,
    payment.method === "pix" && card ? "Pago via Pix (InfinitePay, confirmado sozinho)" : null,
    pix ? `ID do Pix ${pix.endToEndId}` : null,
    pix?.paidAmount && pix.paidAmount !== payment.amount ? `Recebido ${formatBRL(pix.paidAmount)}` : null,
    payment.method === "pix" && !pix && !card ? "Confirmado por você" : null,
  ].filter(Boolean);
  if (details.length === 0 && !card?.receiptUrl) return null;
  return (
    <p className="flex w-full flex-wrap gap-x-3 gap-y-1 pl-6 text-xs text-mist">
      {details.map((detail) => (
        <span key={detail} className="tabular-nums">
          {detail}
        </span>
      ))}
      {card?.receiptUrl && (
        <a href={card.receiptUrl} target="_blank" rel="noreferrer" className="text-electric-soft hover:underline">
          Comprovante
        </a>
      )}
    </p>
  );
}

interface PaymentPartsProps {
  order: Order;
  busy: boolean;
  onConfirmPix: (order: Order, payment: OrderPayment) => void;
}

/**
 * Partes do pagamento: cartão confirma sozinho pela InfinitePay e Pix pelo C6. Pix sem cobrança no C6 (QR Code
 * estático da chave) o Jota confirma ao ver o dinheiro na conta; o botão fica também para o C6, se o aviso atrasar.
 */
function PaymentParts({ order, busy, onConfirmPix }: PaymentPartsProps) {
  if (order.payments.length === 0) return null;
  return (
    <ul className="mt-4 divide-y divide-line rounded-xl border border-line text-sm">
      {order.payments.map((payment) => (
        <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <span className="flex items-center gap-2 text-fog">
            {payment.method === "pix" ? <QrCode aria-hidden className="size-4 text-mist" /> : <CreditCard aria-hidden className="size-4 text-mist" />}
            {paymentPartLabel(payment, order.payments)}
            <span className="text-white tabular-nums">{formatBRL(payment.amount)}</span>
            <span className={cn("text-xs font-semibold", PART_STATUS_TONE[payment.status])}>· {PART_STATUS_LABEL[payment.status]}</span>
            {payment.status === "pending" && (payment.method === "card" || payment.pixCode || payment.checkoutUrl) && (
              <span className="text-xs text-mist">(confirma sozinho)</span>
            )}
          </span>
          {payment.method === "pix" && payment.status === "pending" && order.status === "awaiting_payment" && (
            <Button variant="secondary" disabled={busy} onClick={() => onConfirmPix(order, payment)} className="h-9 px-4 text-xs">
              Confirmar Pix recebido
            </Button>
          )}
          {payment.status === "paid" && <PaymentProof payment={payment} />}
        </li>
      ))}
    </ul>
  );
}

/**
 * Pedido de carrinho: o principal cobra todas as contas (por isso as cobranças passam do valor da conta)
 * e os outros acompanham o pagamento dele. Buscar o código do principal lista o carrinho inteiro.
 */
function CartNote({ order, cartSize, onShowCart }: { order: Order; cartSize: number; onShowCart: (code: string) => void }) {
  const { cartCode } = order;
  if (!cartCode) return null;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-xl border border-electric/25 bg-electric/[0.06] px-3 py-2 text-xs text-fog">
      <ShoppingBag aria-hidden className="size-3.5 shrink-0 text-electric" />
      {isCartLead(order) ? (
        <span>Principal do carrinho de {cartSize} contas: o pagamento abaixo é de todas.</span>
      ) : (
        <span>
          Comprada no carrinho do pedido <span className="font-mono font-semibold text-white">{cartCode}</span>: paga junto com ele.
        </span>
      )}
      <button type="button" onClick={() => onShowCart(cartCode)} className="font-medium text-electric-soft hover:underline">
        Ver o carrinho
      </button>
    </p>
  );
}

/** Pagamento que caiu depois do cancelamento, com a conta já em outras mãos: o cliente precisa do dinheiro de volta. */
function RefundNotice({ order, busy, onRefunded }: { order: Order; busy: boolean; onRefunded: (order: Order) => void }) {
  if (!needsRefund(order)) return null;
  return (
    <div
      role="alert"
      className="mt-4 flex flex-col gap-3 rounded-xl border border-amber-400/40 bg-amber-400/[0.08] p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="flex gap-2 text-fog">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-300" />
        <span>
          <strong className="font-semibold text-white">Pago sem conta: estornar {formatBRL(paidAmountOf(order))}.</strong>{" "}
          {order.customer.name.split(" ")[0]} pagou depois que o pedido foi cancelado e a conta não estava mais livre. Devolva o
          valor ou ofereça outra conta.
        </span>
      </p>
      <Button variant="secondary" disabled={busy} onClick={() => onRefunded(order)} className="h-9 shrink-0 px-4 text-xs">
        Já estornei
      </Button>
    </div>
  );
}

/** "Reembolsar" fica junto das outras ações do pedido pago ou entregue. */
function RefundButton({ order, busy, onRefund }: { order: Order; busy: boolean; onRefund: (order: Order) => void }) {
  if (!canRefund(order)) return null;
  return (
    <Button variant="ghost" disabled={busy} onClick={() => onRefund(order)} aria-haspopup="dialog">
      <Undo2 aria-hidden className="size-4" /> Reembolsar
    </Button>
  );
}

/** "Conta banida" fica ao lado do Reembolsar. */
function BanButton({ order, busy, onBan }: { order: Order; busy: boolean; onBan: (order: Order) => void }) {
  if (!canReportBan(order)) return null;
  return (
    <Button variant="ghost" disabled={busy} onClick={() => onBan(order)} aria-haspopup="dialog" className="text-[#ff7a7a] hover:text-[#ff9a9a]">
      <Ban aria-hidden className="size-4" /> Conta banida
    </Button>
  );
}

/** Qual conta foi banida, quando e como o cliente foi atendido. */
/** Encomenda: a faixa paga e em que pé está (esperando a conta, prazo vencido ou conta já separada). */
function PreorderNote({ order }: { order: Order }) {
  const preorder = order.preorder;
  if (!preorder) return null;
  const overdue = isPreorderOverdue(order);
  const deadline = preorder.deadlineAt ? ` até ${formatPreorderDeadline(preorder.deadlineAt)}` : "";
  const state = preorder.assignedAt
    ? `conta separada em ${formatDate(preorder.assignedAt)}. Falta entregar.`
    : isAwaitingStock(order)
      ? overdue
        ? "prazo vencido. Combine com o cliente: dinheiro de volta ou crédito (Reembolsar)."
        : `esperando a conta chegar${deadline}. Ela é separada sozinha quando você anunciar uma conta dessa faixa.`
      : order.status === "awaiting_payment"
        ? "esperando o pagamento."
        : "";
  return (
    <p
      className={cn(
        "mt-4 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs",
        overdue ? "border-alert/40 bg-alert/[0.07] text-white" : "border-electric/30 bg-electric/[0.06] text-fog",
      )}
    >
      <CalendarClock aria-hidden className="mt-0.5 size-4 shrink-0 text-electric" />
      <span>
        <span className="font-semibold text-white">Encomenda {preorderTitle(preorder)}</span>
        {state && `: ${state}`}
      </span>
    </p>
  );
}

function BanSummary({ order }: { order: Order }) {
  if (!order.bannedAt || !order.banResolution) return null;
  return (
    <p className="mt-4 flex gap-2 rounded-xl border border-[#ff7a7a]/35 bg-[#ff7a7a]/[0.06] px-3 py-2 text-xs text-fog">
      <Ban aria-hidden className="mt-0.5 size-3.5 shrink-0 text-[#ff9a9a]" />
      <span>
        <strong className="font-semibold text-white">{order.bannedAccountHandle}</strong> banida em {dateTime.format(new Date(order.bannedAt))}.{" "}
        {BAN_RESOLUTION_LABEL[order.banResolution]}
        {order.banResolution === "replacement" && `: ${order.accountHandle}`}. Comissão do afiliado cancelada.
        {order.banNote && <span className="mt-1 block text-mist">“{order.banNote}”</span>}
      </span>
    </p>
  );
}

/** Saldo enviado de novo à cliente pelo card do pedido, caso ela tenha perdido o código. */
function ResendCreditLink({ order, code }: { order: Order; code: string }) {
  const url = creditWhatsappUrlOf(order.customer, { code, amount: refundedAmountOf(order) });
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 font-semibold text-sky-200 hover:underline">
      Enviar o código no WhatsApp
    </a>
  );
}

/** Venda reembolsada pelo painel: quando, como (dinheiro ou saldo) e o motivo anotado. O valor já aparece no selo do status. */
function RefundSummary({ order }: { order: Order }) {
  if (!order.refundedAt || order.status === "canceled") return null;
  const when = dateTime.format(new Date(order.refundedAt));
  const creditCode = isRefundedToCredit(order) ? order.refundCreditCode : null;
  return (
    <p className="mt-4 flex gap-2 rounded-xl border border-sky-300/30 bg-sky-300/[0.06] px-3 py-2 text-xs text-fog">
      <Undo2 aria-hidden className="mt-0.5 size-3.5 shrink-0 text-sky-200" />
      <span>
        {creditCode ? (
          <>
            Virou saldo em {when}: código <strong className="font-mono text-white">{creditCode}</strong>, vale uma compra. A venda segue no histórico
            e o valor não entrou em despesas.
          </>
        ) : (
          <>Reembolsado em {when}. A venda segue no histórico e o valor está em Reembolsos, no Financeiro.</>
        )}
        {order.refundNote && <span className="mt-1 block text-mist">“{order.refundNote}”</span>}
        {creditCode && <ResendCreditLink order={order} code={creditCode} />}
      </span>
    </p>
  );
}

interface OrderCardProps {
  order: Order;
  /** Quantas contas tem o carrinho deste pedido (0 fora de carrinho). */
  cartSize: number;
  onShowCart: (cartCode: string) => void;
  guaranteeDays: number;
  templates: MessageTemplates;
  busy: boolean;
  onAction: (order: Order, status: OrderStatus) => void;
  onConfirmPix: (order: Order, payment: OrderPayment) => void;
  onRefunded: (order: Order) => void;
  onRefund: (order: Order) => void;
  onBan: (order: Order) => void;
  /** Mostra o atalho para Finalizados: só para quem pode abrir a tela. */
  showFinalized: boolean;
}

function OrderCard({ order, cartSize, onShowCart, guaranteeDays, templates, busy, onAction, onConfirmPix, onRefunded, onRefund, onBan, showFinalized }: OrderCardProps) {
  const actions = nextStatusesOf(order);
  const refunded = isRefunded(order);
  const reduceMotion = useReducedMotion();
  return (
    <motion.li
      layout={!reduceMotion}
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? undefined : { opacity: 0, x: -24 }}
      transition={{ duration: 0.25 }}
      className="rounded-2xl border border-line bg-surface/60 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm font-semibold text-white">{order.code}</p>
          <p className="text-xs text-mist">
            Pedido em {dateTime.format(new Date(order.createdAt))}
            {order.status === "delivered" && ` · entregue em ${formatDate(deliveredAtOf(order))}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <OrderStatusBadge order={order} />
          {order.status === "delivered" && !refunded && <WarrantyBadge order={order} guaranteeDays={guaranteeDays} />}
        </div>
      </div>

      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-mist">Cliente</dt>
          <dd className="mt-0.5 font-medium text-white">{order.customer.name}</dd>
          <dd className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {order.customer.email && (
              <a href={`mailto:${order.customer.email}`} className="inline-flex items-center gap-1 text-electric-soft hover:underline">
                <Mail aria-hidden className="size-3.5" /> {order.customer.email}
              </a>
            )}
            {order.customer.whatsapp && (
              <WhatsAppContactLink
                phone={order.customer.whatsapp}
                text={orderMessage(templates, order, guaranteeDays)}
                className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
              >
                <MessageCircle aria-hidden className="size-3.5" /> WhatsApp
              </WhatsAppContactLink>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-mist">Conta</dt>
          <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-white">
            <PlatformGlyph platform={order.accountPlatform} className="size-3.5" />
            {order.accountId ? (
              <Link to={`/admin/contas/${order.accountId}`} className="hover:text-electric-soft hover:underline">
                {order.accountHandle}
              </Link>
            ) : (
              <span>{order.accountHandle}</span>
            )}
          </dd>
          <dd className="text-xs text-mist">
            {order.accountName} · {PLATFORM_LABEL[order.accountPlatform]}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-mist">Valor</dt>
          <dd className="mt-0.5 font-display text-lg font-bold text-white tabular-nums">{formatBRL(order.total)}</dd>
          <dd className="text-xs text-mist">{PAYMENT_PLAN_LABEL[order.paymentMethod]}</dd>
          {order.couponCode && (
            <dd className="text-xs text-emerald-300">
              Cupom {order.couponCode} · {order.discount > 0 ? `−${formatBRL(order.discount)}` : "sem desconto"}
            </dd>
          )}
          {order.loyaltyCredit > 0 && (
            <dd className="text-xs text-emerald-300">Cashback usado · −{formatBRL(order.loyaltyCredit)}</dd>
          )}
        </div>
      </dl>

      <PreorderNote order={order} />
      <CartNote order={order} cartSize={cartSize} onShowCart={onShowCart} />
      <PaymentParts order={order} busy={busy} onConfirmPix={onConfirmPix} />
      <RefundNotice order={order} busy={busy} onRefunded={onRefunded} />
      <BanSummary order={order} />
      <RefundSummary order={order} />

      {order.status === "delivered" && !refunded && (
        <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-end">
          <SendAccessButton order={order} resend />
          <BanButton order={order} busy={busy} onBan={onBan} />
          <RefundButton order={order} busy={busy} onRefund={onRefund} />
          {showFinalized && (
            <Link
              to={`${FINALIZED_PATH}?busca=${encodeURIComponent(order.code)}`}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-electric-soft hover:underline"
            >
              Ver em Finalizados <ArrowRight aria-hidden className="size-4" />
            </Link>
          )}
        </div>
      )}

      {actions.length > 0 && (
        <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
          {order.status === "paid" && !isAwaitingStock(order) && <SendAccessButton order={order} />}
          <BanButton order={order} busy={busy} onBan={onBan} />
          <RefundButton order={order} busy={busy} onRefund={onRefund} />
          {actions.map((status) => (
            <Button
              key={status}
              variant={status === "canceled" ? "ghost" : "primary"}
              size="lg"
              disabled={busy}
              onClick={() => onAction(order, status)}
              className={status === "canceled" ? "text-[#ff7a7a] hover:text-[#ff9a9a]" : undefined}
            >
              {ACTION_LABEL[status]}
            </Button>
          ))}
        </div>
      )}
    </motion.li>
  );
}

export default function OrdersPage() {
  const board = useAdminQuery(loadOrdersBoard, "admin-orders");
  const { reload } = board;
  // Pix confirmado pela conferência do painel: a lista mostra o pedido pago sem precisar recarregar.
  useEffect(() => {
    window.addEventListener(PIX_CONFIRMED_EVENT, reload);
    return () => window.removeEventListener(PIX_CONFIRMED_EVENT, reload);
  }, [reload]);
  const templates = useMessageTemplates();
  const toast = useToast();
  const access = useViewAccess();
  const showFinalized = access !== null && canOpen(access, FINALIZED_PATH);
  const change = useMutation(async (deps, order: Order, status: OrderStatus) => {
    await changeOrderStatus(deps, order, status);
    return true;
  });
  const [tab, setTab] = useState<Tab>("pending");
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useDashboardPeriod(ALL_TIME);
  const [payment, setPayment] = useState<PaymentFilter>("all");
  const [sort, setSort] = useState<OrderSort>("newest");
  const range = useMemo(() => dashboardRangeOf(period), [period]);
  const filtered = period.kind !== "preset" || period.preset !== "all" || payment !== "all";
  const clearFilters = () => {
    setPeriod(ALL_TIME);
    setPayment("all");
  };
  const [toCancel, setToCancel] = useState<Order | null>(null);
  const [pixToConfirm, setPixToConfirm] = useState<{ order: Order; payment: OrderPayment } | null>(null);
  const confirmPix = useMutation(async (deps, order: Order, paymentId: string) => {
    await confirmPixPayment(deps, order, paymentId);
    return true;
  });

  const [toRefund, setToRefund] = useState<Order | null>(null);
  const refund = useMutation(async (deps, order: Order) => {
    await markOrderRefunded(deps, order);
    return true;
  });
  const applyRefund = async () => {
    if (!toRefund) return;
    const result = await refund.run(toRefund);
    setToRefund(null);
    if (!result) {
      toast.show("Não foi possível marcar o estorno.", "error");
      return;
    }
    toast.show("Estorno registrado. O aviso saiu do painel.");
    board.reload();
  };
  const [saleToRefund, setSaleToRefund] = useState<Order | null>(null);
  const onSaleRefunded = ({ restocked, restockAsked, creditCode }: RefundOutcome) => {
    setSaleToRefund(null);
    const done = creditCode ? `Saldo ${creditCode} criado.` : "Reembolso registrado.";
    if (restocked) toast.show(`${done} A conta voltou para a vitrine.`);
    else if (restockAsked) toast.show(`${done} A conta não voltou: outro pedido está com ela.`, "error");
    else toast.show(creditCode ? done : `${done} O valor entrou em despesas.`);
    board.reload();
  };
  const [orderToBan, setOrderToBan] = useState<Order | null>(null);
  const [replacementAccess, setReplacementAccess] = useState<DeliveryTarget | null>(null);
  const onBanned = ({ resolution, creditCode, delivery }: BanOutcome) => {
    setOrderToBan(null);
    if (resolution === "replacement") toast.show("Conta banida registrada. Agora mande o acesso da conta nova.");
    else if (creditCode) toast.show(`Conta banida registrada. Saldo ${creditCode} criado: o código fica no card do pedido.`);
    else toast.show("Conta banida registrada. O reembolso entrou em despesas.");
    setReplacementAccess(delivery);
    board.reload();
  };
  const showRefunds = () => {
    setQuery("");
    clearFilters();
    setTab("canceled");
  };

  const applyPix = async () => {
    if (!pixToConfirm) return;
    const { order, payment } = pixToConfirm;
    const result = await confirmPix.run(order, payment.id);
    setPixToConfirm(null);
    if (!result) {
      toast.show("Não foi possível confirmar o Pix.", "error");
      return;
    }
    const lastOpen = order.payments.every((part) => part.id === payment.id || part.status === "paid");
    toast.show(lastOpen ? "Pix confirmado. O pedido está pago." : "Pix confirmado. Falta a outra parte do pagamento.");
    board.reload();
  };

  const data = board.status === "success" ? board.data : null;
  const refundsDue = useMemo(() => (data ? data.orders.filter(needsRefund) : []), [data]);
  const staged = useMemo(
    () => (data ? data.orders.map((order) => ({ order, stage: orderStageOf(order, data.guaranteeDays) })) : []),
    [data],
  );
  const searched = useMemo(
    () => staged.filter(({ order }) => matchesOrderQuery(order, query) && matchesOrderFilters(order, { range, payment })),
    [staged, query, range, payment],
  );
  const visible = useMemo(
    () => sortOrders(searched.filter(({ order, stage }) => inTab(tab, order, stage)).map(({ order }) => order), sort),
    [searched, tab, sort],
  );
  const pagination = usePagination(visible, {
    list: "orders",
    resetKey: [tab, query, JSON.stringify(period), payment, sort].join("|"),
  });
  const narrowed = query.trim() !== "" || filtered;
  const cartSizes = useMemo(() => {
    const sizes = new Map<string, number>();
    for (const order of data?.orders ?? []) {
      if (order.cartCode) sizes.set(order.cartCode, (sizes.get(order.cartCode) ?? 0) + 1);
    }
    return sizes;
  }, [data]);
  const showCart = (cartCode: string) => {
    setQuery(cartCode);
    setTab("all");
    clearFilters();
  };
  const countOf = (id: Tab) => (data ? searched.filter(({ order, stage }) => inTab(id, order, stage)).length : null);

  const apply = async (order: Order, status: OrderStatus) => {
    const result = await change.run(order, status);
    setToCancel(null);
    if (!result) {
      toast.show("Não foi possível atualizar o pedido.", "error");
      return;
    }
    toast.show(DONE_MESSAGE[status]);
    board.reload();
  };

  const onAction = (order: Order, status: OrderStatus) => {
    if (status === "canceled") setToCancel(order);
    else void apply(order, status);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pedidos"
        description={
          <>
            Todos os clientes e suas contas: pendentes, entregues (garantia valendo) e finalizadas (garantia encerrada).
            {showFinalized && (
              <>
                {" "}Entregues e finalizadas também ficam em{" "}
                <Link to={FINALIZED_PATH} className="text-electric-soft underline-offset-4 hover:underline">
                  Finalizados
                </Link>
                .
              </>
            )}
          </>
        }
      />

      <SearchInput label="Buscar pedido" placeholder="Buscar por cliente, e-mail, pedido ou conta" value={query} onChange={setQuery} />

      <div className="flex flex-wrap items-center gap-3">
        <DashboardPeriodPicker value={period} onChange={setPeriod} align="start" label="Data do pedido" />
        <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
          <FilterSelect label="Forma de pagamento" className="sm:w-48" value={payment} options={PAYMENT_OPTIONS} onChange={setPayment} />
          <FilterSelect label="Ordenar" className="sm:w-44" value={sort} options={SORT_OPTIONS} onChange={setSort} />
        </div>
        {filtered && (
          <button type="button" onClick={clearFilters} className="text-sm font-medium text-electric-soft hover:underline">
            Limpar filtros
          </button>
        )}
      </div>

      <div role="group" aria-label="Filtrar pedidos" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {TABS.map((item) => {
          const count = countOf(item.id);
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={tab === item.id}
              onClick={() => setTab(item.id)}
              className={cn(
                "shrink-0 rounded-full border px-4 py-2 text-sm transition-colors",
                tab === item.id ? "border-electric bg-electric/15 text-white" : "border-line-strong text-mist hover:text-white",
              )}
            >
              {item.label}
              {count !== null && <span className="ml-1.5 text-xs text-mist tabular-nums">{count}</span>}
            </button>
          );
        })}
      </div>

      {refundsDue.length > 0 && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/[0.08] p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex gap-2 text-fog">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-300" />
            <span>
              <strong className="font-semibold text-white">
                {refundsDue.length === 1 ? "1 cliente pagou e ficou sem conta" : `${refundsDue.length} clientes pagaram e ficaram sem conta`}
              </strong>
              : o pagamento caiu depois que o pedido foi cancelado. Estorne ou ofereça outra conta.
            </span>
          </p>
          <Button variant="secondary" onClick={showRefunds} className="h-9 shrink-0 px-4 text-xs">
            Ver em Cancelados
          </Button>
        </div>
      )}

      {change.error && <InlineError message={change.error.message} />}
      {refund.error && <InlineError message={refund.error.message} />}
      {confirmPix.error && <InlineError message={confirmPix.error.message} />}
      {board.status === "loading" && <LoadingBlock />}
      {board.status === "error" && <ErrorState message={board.error.message} onRetry={board.reload} />}
      {data && visible.length === 0 && (
        <EmptyState
          title={narrowed ? "Nada encontrado" : EMPTY_TITLE[tab]}
          description={
            narrowed
              ? "Mude a data, a forma de pagamento, a aba ou confira o que foi digitado."
              : "Quando alguém finaliza a compra no site, o pedido aparece aqui com os dados do cliente."
          }
        />
      )}
      {visible.length > 0 && (
        <div ref={pagination.anchorRef} className="scroll-mt-24 space-y-6">
          {/* Trocar de página monta a lista de novo: os cards da página anterior não ficam animando a saída. */}
          <ul key={`${pagination.page}-${pagination.pageSize}`} className="space-y-3">
            <AnimatePresence initial={false}>
              {pagination.pageItems.map((order) => (
                <OrderCard
                  key={order.code}
                  order={order}
                  cartSize={order.cartCode ? (cartSizes.get(order.cartCode) ?? 0) : 0}
                  onShowCart={showCart}
                  guaranteeDays={data?.guaranteeDays ?? 0}
                  templates={templates}
                  busy={change.pending || confirmPix.pending || refund.pending}
                  onAction={onAction}
                  onConfirmPix={(order, payment) => setPixToConfirm({ order, payment })}
                  onRefunded={setToRefund}
                  onRefund={setSaleToRefund}
                  onBan={setOrderToBan}
                  showFinalized={showFinalized}
                />
              ))}
            </AnimatePresence>
          </ul>
          <Pagination pagination={pagination} noun={ORDER_NOUN} />
        </div>
      )}

      <ConfirmDialog
        open={toCancel !== null}
        title="Cancelar este pedido?"
        description={
          <>
            O pedido <strong className="text-white">{toCancel?.code}</strong> é cancelado e a conta volta para a vitrine, a
            menos que outro pedido esteja segurando ela.
          </>
        }
        confirmLabel="Cancelar pedido"
        pending={change.pending}
        onConfirm={() => toCancel && void apply(toCancel, "canceled")}
        onClose={() => setToCancel(null)}
      />

      <ConfirmDialog
        open={toRefund !== null}
        title="Já devolveu o dinheiro?"
        description={
          <>
            Marque só depois de estornar{" "}
            <strong className="text-white">{toRefund ? formatBRL(paidAmountOf(toRefund)) : ""}</strong> do pedido{" "}
            <strong className="text-white">{toRefund?.code}</strong> (na InfinitePay ou no C6) ou de combinar outra conta com o
            cliente. O aviso sai do painel.
          </>
        }
        confirmLabel="Já estornei"
        pending={refund.pending}
        onConfirm={() => void applyRefund()}
        onClose={() => setToRefund(null)}
      />

      <RefundOrderDialog order={saleToRefund} onClose={() => setSaleToRefund(null)} onRefunded={onSaleRefunded} />
      <BanAccountDialog order={orderToBan} onClose={() => setOrderToBan(null)} onBanned={onBanned} />
      <DeliveryDialog order={replacementAccess} onClose={() => setReplacementAccess(null)} />

      <ConfirmDialog
        open={pixToConfirm !== null}
        title="O Pix caiu na conta?"
        description={
          <>
            Confira no app do C6 um Pix de{" "}
            <strong className="text-white">{pixToConfirm ? formatBRL(pixToConfirm.payment.amount) : ""}</strong> com o código{" "}
            <strong className="text-white">{pixToConfirm?.order.code}</strong> na descrição antes de confirmar.
          </>
        }
        confirmLabel="Confirmar Pix recebido"
        pending={confirmPix.pending}
        onConfirm={() => void applyPix()}
        onClose={() => setPixToConfirm(null)}
      />
    </div>
  );
}
