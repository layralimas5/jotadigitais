import { Banknote, RefreshCw, Wallet } from "lucide-react";
import { useId, useMemo, useState, type FormEvent } from "react";
import { listAllAccounts, reportBannedAccount } from "@/application/admin-use-cases";
import { normalizeSearch } from "@/application/catalog";
import { fieldErrorsOf, orderBanSchema } from "@/application/schemas";
import type { Account } from "@/domain/account";
import { formatBRL, formatCentsInput, parseMoneyToCents } from "@/domain/money";
import { MAX_REFUND_NOTE_LENGTH, maxRefundOf, type BanResolution, type DeliveryTarget, type Order } from "@/domain/order";
import { PLATFORM_LABEL } from "@/domain/platform";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { InlineError } from "../components/AdminUi";
import { SegmentedField, SelectField, TextAreaField } from "../components/FormControls";
import { Modal } from "../components/Modal";
import { useAdminQuery, useMutation } from "../hooks";

export interface BanOutcome {
  resolution: BanResolution;
  /** Código do saldo quando o cliente ficou com saldo. */
  creditCode: string | null;
  amount: number | null;
  /** Conta nova para mandar o acesso, quando o cliente recebeu outra conta. */
  delivery: DeliveryTarget | null;
}

const RESOLUTION_OPTIONS = [
  { value: "replacement", label: "Outra conta", icon: <RefreshCw aria-hidden className="size-4 shrink-0" /> },
  { value: "money", label: "Dinheiro", icon: <Banknote aria-hidden className="size-4 shrink-0" /> },
  { value: "credit", label: "Saldo", icon: <Wallet aria-hidden className="size-4 shrink-0" /> },
] as const;

const RESOLUTION_TEXT: Record<BanResolution, { explanation: string; submit: string }> = {
  replacement: {
    explanation: "O pedido passa para a conta nova, sem lançar nada de novo no Financeiro. Depois você manda o acesso pelo WhatsApp.",
    submit: "Marcar banida e trocar",
  },
  money: {
    explanation: "O valor volta para o cliente e entra como despesa em Reembolsos, no Financeiro.",
    submit: "Marcar banida e reembolsar",
  },
  credit: {
    explanation: "O valor vira um código de desconto de uso único para a próxima compra. Não entra como despesa.",
    submit: "Marcar banida e gerar saldo",
  },
};

interface BanFormValues {
  resolution: BanResolution;
  amount: string;
  query: string;
  newAccountId: string;
  note: string;
}

/** Contas à venda para trocar, a da mesma rede primeiro. */
function useStockOptions(order: Order, query: string, selectedId: string) {
  const stock = useAdminQuery(listAllAccounts, "ban-account-stock");
  const accounts = useMemo(() => (stock.status === "success" ? stock.data : []), [stock]);
  const options = useMemo(() => {
    const needle = normalizeSearch(query);
    const available = accounts
      .filter((item) => item.status === "available" && (item.id === selectedId || normalizeSearch(`${item.displayName} ${item.handle}`).includes(needle)))
      .sort((a, b) => Number(b.platform === order.accountPlatform) - Number(a.platform === order.accountPlatform));
    const empty = stock.status === "loading" ? "Carregando o estoque…" : "Nenhuma conta disponível com essa busca";
    return [
      { value: "", label: available.length === 0 ? empty : "Escolha a conta" },
      ...available.map((item) => ({ value: item.id, label: `${item.handle} · ${PLATFORM_LABEL[item.platform]} · ${formatBRL(item.price)}` })),
    ];
  }, [accounts, order.accountPlatform, query, selectedId, stock.status]);
  const find = (id: string): Account | undefined => accounts.find((item) => item.id === id);
  return { options, find, error: stock.status === "error" ? stock.error.message : null };
}

interface BanFormProps {
  order: Order;
  onClose: () => void;
  onDone: (outcome: BanOutcome) => void;
}

function BanForm({ order, onClose, onDone }: BanFormProps) {
  const formId = useId();
  const [values, setValues] = useState<BanFormValues>(() => ({
    resolution: "replacement",
    amount: formatCentsInput(order.total),
    query: "",
    newAccountId: "",
    note: "",
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const report = useMutation((deps, raw: unknown) => reportBannedAccount(deps, order, raw));
  const stock = useStockOptions(order, values.query, values.newAccountId);
  const maxAmount = maxRefundOf(order);
  const text = RESOLUTION_TEXT[values.resolution];
  const update = (patch: Partial<BanFormValues>) => setValues((current) => ({ ...current, ...patch }));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const raw = {
      resolution: values.resolution,
      amount: values.resolution === "replacement" ? null : parseMoneyToCents(values.amount),
      newAccountId: values.newAccountId || null,
      note: values.note,
    };
    const parsed = orderBanSchema(maxAmount).safeParse(raw);
    if (!parsed.success) {
      setErrors(fieldErrorsOf(parsed.error));
      return;
    }
    setErrors({});
    const result = await report.run(raw);
    if (!result) return;
    const newAccount = parsed.data.newAccountId ? stock.find(parsed.data.newAccountId) : undefined;
    onDone({
      resolution: parsed.data.resolution,
      creditCode: result.creditCode,
      amount: parsed.data.amount,
      delivery: newAccount
        ? {
            code: order.code,
            accountId: newAccount.id,
            accountHandle: newAccount.handle,
            accountPlatform: newAccount.platform,
            customer: order.customer,
            total: order.total,
          }
        : null,
    });
  };

  return (
    <div className="space-y-5 text-sm">
      <p className="rounded-xl border border-line bg-white/[0.03] px-3 py-2 text-xs leading-relaxed text-fog">
        A comissão do afiliado deste pedido é cancelada e <strong className="text-white">{order.accountHandle}</strong> não volta para a
        vitrine. O pedido fica em Pedidos &gt; Banidas.
      </p>
      <form id={formId} noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
        <div>
          <SegmentedField
            legend="Como atender o cliente?"
            name="banResolution"
            columns={3}
            value={values.resolution}
            options={RESOLUTION_OPTIONS}
            onChange={(resolution) => update({ resolution })}
          />
          <p className="mt-2 text-xs leading-relaxed text-mist">{text.explanation}</p>
        </div>
        {values.resolution === "replacement" ? (
          <>
            <TextField
              label="Buscar no estoque"
              name="banQuery"
              type="search"
              placeholder="Nome ou @"
              value={values.query}
              onChange={(event) => update({ query: event.target.value })}
            />
            <SelectField
              label="Conta que o cliente vai receber"
              name="banNewAccount"
              options={stock.options}
              value={values.newAccountId}
              onChange={(event) => update({ newAccountId: event.target.value })}
              error={errors.newAccountId ?? stock.error ?? undefined}
            />
          </>
        ) : (
          <TextField
            label={values.resolution === "money" ? "Valor devolvido (R$)" : "Valor do saldo (R$)"}
            name="banAmount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="150,00"
            value={values.amount}
            onChange={(event) => update({ amount: event.target.value })}
            error={errors.amount}
            hint={`Até ${formatBRL(maxAmount)}.`}
          />
        )}
        <TextAreaField
          label="Observação (opcional)"
          name="banNote"
          rows={2}
          maxLength={MAX_REFUND_NOTE_LENGTH}
          placeholder="Ex.: TikTok baniu 3 dias depois da entrega"
          value={values.note}
          onChange={(event) => update({ note: event.target.value })}
          error={errors.note}
        />
      </form>
      {report.error && <InlineError message={report.error.message} />}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onClose} disabled={report.pending}>
          Voltar
        </Button>
        <Button type="submit" form={formId} disabled={report.pending}>
          {report.pending ? "Aguarde…" : text.submit}
        </Button>
      </div>
    </div>
  );
}

interface BanAccountDialogProps {
  /** Pedido da conta banida; nulo fecha a janela. */
  order: Order | null;
  onClose: () => void;
  onBanned: (outcome: BanOutcome) => void;
}

/** "Conta banida" ao lado do Reembolsar: trava a comissão, tira a conta da vitrine e atende o cliente. */
export function BanAccountDialog({ order, onClose, onBanned }: BanAccountDialogProps) {
  return (
    <Modal
      open={order !== null}
      title={order ? `Conta banida no pedido ${order.code}` : "Conta banida"}
      description={order && <>Cliente {order.customer.name.split(" ")[0]}. O pedido continua no histórico.</>}
      onClose={onClose}
      placement="center"
    >
      {order && <BanForm key={order.code} order={order} onClose={onClose} onDone={onBanned} />}
    </Modal>
  );
}
