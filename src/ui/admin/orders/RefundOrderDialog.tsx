import { useId, useState, type FormEvent } from "react";
import { refundOrder } from "@/application/admin-use-cases";
import { fieldErrorsOf, orderRefundSchema } from "@/application/schemas";
import { formatBRL, formatCentsInput, parseMoneyToCents } from "@/domain/money";
import { MAX_REFUND_NOTE_LENGTH, maxRefundOf, type Order } from "@/domain/order";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { InlineError } from "../components/AdminUi";
import { TextAreaField, ToggleField } from "../components/FormControls";
import { Modal } from "../components/Modal";
import { useMutation } from "../hooks";

export interface RefundOutcome {
  restocked: boolean;
  /** O Jota pediu a volta da conta; com `restocked` falso, outro pedido ativo está com ela. */
  restockAsked: boolean;
}

interface RefundFormValues {
  amount: string;
  restock: boolean;
  note: string;
}

const valuesFor = (order: Order): RefundFormValues => ({ amount: formatCentsInput(order.total), restock: order.accountId !== null, note: "" });

const rawOf = (values: RefundFormValues) => ({ amount: parseMoneyToCents(values.amount), restock: values.restock, note: values.note });

interface RefundFormProps {
  order: Order;
  onClose: () => void;
  onRefunded: (outcome: RefundOutcome) => void;
}

/** O formulário nasce a cada abertura (o Modal só monta o conteúdo aberto): valores e erro voltam ao início. */
function RefundForm({ order, onClose, onRefunded }: RefundFormProps) {
  const formId = useId();
  const [values, setValues] = useState(() => valuesFor(order));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const refund = useMutation((deps, raw: unknown) => refundOrder(deps, order, raw));
  const maxAmount = maxRefundOf(order);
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
    if (result) onRefunded({ restocked: result.restocked, restockAsked: values.restock });
  };

  return (
    <div className="space-y-5 text-sm">
      <form id={formId} noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
        <TextField
          label="Valor do reembolso (R$)"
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
          placeholder="Ex.: cliente desistiu, conta caiu na garantia"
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
          {refund.pending ? "Aguarde…" : "Confirmar reembolso"}
        </Button>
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

/**
 * "Reembolsar" venda paga ou entregue: valor (o total da conta, editável para reembolso parcial), se a conta volta
 * para a vitrine e uma observação. O pedido continua no histórico e o valor vira despesa em Reembolsos.
 */
export function RefundOrderDialog({ order, onClose, onRefunded }: RefundOrderDialogProps) {
  return (
    <Modal
      open={order !== null}
      title={order ? `Reembolsar o pedido ${order.code}` : "Reembolsar"}
      description={
        order && (
          <>
            Conta <strong className="text-white">{order.accountHandle}</strong> de {order.customer.name.split(" ")[0]}. O pedido continua no
            histórico e o valor entra como despesa em Reembolsos, no Financeiro.
          </>
        )
      }
      onClose={onClose}
      placement="center"
    >
      {order && <RefundForm order={order} onClose={onClose} onRefunded={onRefunded} />}
    </Modal>
  );
}
