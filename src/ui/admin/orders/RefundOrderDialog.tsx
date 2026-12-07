import { Banknote, MessageCircle, Wallet } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { refundOrder } from "@/application/admin-use-cases";
import { fieldErrorsOf, orderRefundSchema } from "@/application/schemas";
import { formatBRL, formatCentsInput, parseMoneyToCents } from "@/domain/money";
import { MAX_REFUND_NOTE_LENGTH, maxRefundOf, type Order, type RefundMethod } from "@/domain/order";
import { Button, buttonClasses } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { InlineError } from "../components/AdminUi";
import { SegmentedField, TextAreaField, ToggleField } from "../components/FormControls";
import { Modal } from "../components/Modal";
import { CopyButton } from "../emails/CopyButton";
import { useCopy } from "../emails/use-copy";
import { useMutation } from "../hooks";
import { creditWhatsappUrlOf, type IssuedCredit } from "./credit-message";

export interface RefundOutcome {
  restocked: boolean;
  /** O Jota pediu a volta da conta; com `restocked` falso, outro pedido ativo está com ela. */
  restockAsked: boolean;
  /** Código do saldo quando o reembolso virou saldo. */
  creditCode: string | null;
}

interface RefundFormValues {
  method: RefundMethod;
  amount: string;
  restock: boolean;
  note: string;
}

const METHOD_OPTIONS = [
  { value: "money", label: "Em dinheiro", icon: <Banknote aria-hidden className="size-4" /> },
  { value: "credit", label: "Virar saldo", icon: <Wallet aria-hidden className="size-4" /> },
] as const;

const METHOD_TEXT: Record<RefundMethod, { explanation: string; amountLabel: string; submit: string }> = {
  money: {
    explanation: "O valor volta para o cliente e entra como despesa em Reembolsos, no Financeiro.",
    amountLabel: "Valor do reembolso (R$)",
    submit: "Confirmar reembolso",
  },
  credit: {
    explanation:
      "O valor vira um código de desconto de uso único para a próxima compra. Não entra como despesa: o dinheiro fica no caixa. Se a próxima conta for mais barata, a diferença não fica guardada.",
    amountLabel: "Valor do saldo (R$)",
    submit: "Gerar saldo",
  },
};

const valuesFor = (order: Order): RefundFormValues => ({
  method: "money",
  amount: formatCentsInput(order.total),
  restock: order.accountId !== null,
  note: "",
});

const rawOf = (values: RefundFormValues) => ({
  method: values.method,
  amount: parseMoneyToCents(values.amount),
  restock: values.restock,
  note: values.note,
});

interface RefundFormProps {
  order: Order;
  onClose: () => void;
  onDone: (outcome: RefundOutcome, credit: IssuedCredit | null) => void;
}

/** O formulário nasce a cada abertura (o Modal só monta o conteúdo aberto): valores e erro voltam ao início. */
function RefundForm({ order, onClose, onDone }: RefundFormProps) {
  const formId = useId();
  const [values, setValues] = useState(() => valuesFor(order));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const refund = useMutation((deps, raw: unknown) => refundOrder(deps, order, raw));
  const maxAmount = maxRefundOf(order);
  const text = METHOD_TEXT[values.method];
  const update = (patch: Partial<RefundFormValues>) => setValues((current) => ({ ...current, ...patch }));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const raw = rawOf(values);
    const parsed = orderRefundSchema(maxAmount).safeParse(raw);
    if (!parsed.success) {
      setErrors(fieldErrorsOf(parsed.error));
      return;
    }
    setErrors({});
    const result = await refund.run(raw);
    if (!result) return;
    const outcome = { restocked: result.restocked, restockAsked: values.restock, creditCode: result.creditCode };
    onDone(outcome, result.creditCode ? { code: result.creditCode, amount: parsed.data.amount } : null);
  };

  return (
    <div className="space-y-5 text-sm">
      <form id={formId} noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
        <div>
          <SegmentedField legend="Como devolver?" name="refundMethod" value={values.method} options={METHOD_OPTIONS} onChange={(method) => update({ method })} />
          <p className="mt-2 text-xs leading-relaxed text-mist">{text.explanation}</p>
        </div>
        <TextField
          label={text.amountLabel}
          name="refundAmount"
          inputMode="decimal"
          autoComplete="off"
          placeholder="150,00"
          value={values.amount}
          onChange={(event) => update({ amount: event.target.value })}
          error={errors.amount}
          hint={`Até ${formatBRL(maxAmount)}. Devolveu só uma parte? Mude o valor.`}
        />
        {order.accountId && (
          <ToggleField
            label="Voltar a conta para a vitrine"
            description="Fica disponível para venda de novo. Desligue se o cliente ficou com a conta ou ela foi perdida."
            checked={values.restock}
            onChange={(restock) => update({ restock })}
            name="refundRestock"
          />
        )}
        <TextAreaField
          label="Observação (opcional)"
          name="refundNote"
          rows={2}
          maxLength={MAX_REFUND_NOTE_LENGTH}
          placeholder="Ex.: cliente desistiu, comprou a conta errada"
          value={values.note}
          onChange={(event) => update({ note: event.target.value })}
          error={errors.note}
        />
      </form>
      {refund.error && <InlineError message={refund.error.message} />}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onClose} disabled={refund.pending}>
          Voltar
        </Button>
        <Button type="submit" form={formId} disabled={refund.pending}>
          {refund.pending ? "Aguarde…" : text.submit}
        </Button>
      </div>
    </div>
  );
}

/** Depois de gerar o saldo: o código para copiar e o atalho para mandar para a cliente no WhatsApp. */
function CreditIssued({ order, credit, onFinish }: { order: Order; credit: IssuedCredit; onFinish: () => void }) {
  const copy = useCopy();
  const whatsappUrl = creditWhatsappUrlOf(order.customer, credit);
  return (
    <div className="space-y-5 text-sm">
      <p className="text-fog">
        Saldo de <strong className="text-white">{formatBRL(credit.amount)}</strong> criado para {order.customer.name.split(" ")[0]}. Ele vale uma
        compra e já está em Cupons.
      </p>
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-electric/35 bg-electric/[0.07] px-4 py-3">
        <span className="font-mono text-lg font-semibold tracking-wider text-white">{credit.code}</span>
        <CopyButton label="Copiar código do saldo" onCopy={() => void copy(credit.code, "Código copiado.")} />
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onFinish}>
          Concluir
        </Button>
        {whatsappUrl && (
          <a href={whatsappUrl} target="_blank" rel="noreferrer" onClick={onFinish} className={buttonClasses({ className: "gap-2" })}>
            <MessageCircle aria-hidden className="size-4" /> Enviar no WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}

interface RefundOrderDialogProps {
  /** Pedido a reembolsar; nulo fecha a janela. */
  order: Order | null;
  onClose: () => void;
  onRefunded: (outcome: RefundOutcome) => void;
}

interface Issued {
  outcome: RefundOutcome;
  credit: IssuedCredit;
}

/**
 * "Reembolsar" venda paga ou entregue: em dinheiro (vira despesa em Reembolsos) ou como saldo (cupom de uso único
 * para a próxima compra), o valor (o total da conta, editável para reembolso parcial), se a conta volta para a
 * vitrine e uma observação. O pedido continua no histórico.
 */
export function RefundOrderDialog({ order, onClose, onRefunded }: RefundOrderDialogProps) {
  const [issued, setIssued] = useState<Issued | null>(null);
  const finish = (outcome: RefundOutcome) => {
    setIssued(null);
    onRefunded(outcome);
  };
  const onDone = (outcome: RefundOutcome, credit: IssuedCredit | null) => (credit ? setIssued({ outcome, credit }) : finish(outcome));

  return (
    <Modal
      open={order !== null}
      title={order ? `Reembolsar o pedido ${order.code}` : "Reembolsar"}
      description={
        order &&
        !issued && (
          <>
            Conta <strong className="text-white">{order.accountHandle}</strong> de {order.customer.name.split(" ")[0]}. O pedido continua no histórico.
          </>
        )
      }
      onClose={issued ? () => finish(issued.outcome) : onClose}
      placement="center"
    >
      {order &&
        (issued ? (
          <CreditIssued order={order} credit={issued.credit} onFinish={() => finish(issued.outcome)} />
        ) : (
          <RefundForm order={order} onClose={onClose} onDone={onDone} />
        ))}
    </Modal>
  );
}
