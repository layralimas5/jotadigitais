import { Ban, Store, Tag } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { sellAccountOutside, swapCustomerAccount } from "@/application/admin-use-cases";
import { normalizeSearch } from "@/application/catalog";
import { accountSwapSchema, fieldErrorsOf, outsideSaleSchema } from "@/application/schemas";
import type { Account } from "@/domain/account";
import { EXPENSE_PAYMENT_METHODS, EXPENSE_PAYMENT_METHOD_LABEL } from "@/domain/finance";
import { MAX_REFUND_NOTE_LENGTH, type DeliveryTarget } from "@/domain/order";
import type { OldAccountFate } from "@/domain/outside-sale";
import { PLATFORM_LABEL } from "@/domain/platform";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { InlineError } from "../components/AdminUi";
import { SegmentedField, SelectField, TextAreaField } from "../components/FormControls";
import { Modal } from "../components/Modal";
import { formatCentsInput, parseMoneyToCents } from "../forms/account-form";
import { useMutation } from "../hooks";

type HandOverMode = "sale" | "swap";

const MODE_OPTIONS: { value: HandOverMode; label: string }[] = [
  { value: "sale", label: "Vender por fora" },
  { value: "swap", label: "Trocar conta" },
];

const PAYMENT_OPTIONS = EXPENSE_PAYMENT_METHODS.map((method) => ({ value: method, label: EXPENSE_PAYMENT_METHOD_LABEL[method] }));

const FATE_OPTIONS = [
  { value: "restock", label: "Vitrine", icon: <Store aria-hidden className="size-4 shrink-0" /> },
  { value: "banned", label: "Banida", icon: <Ban aria-hidden className="size-4 shrink-0" /> },
  { value: "sold", label: "Vendida", icon: <Tag aria-hidden className="size-4 shrink-0" /> },
] as const;

const FATE_TEXT: Record<OldAccountFate, string> = {
  restock: "A conta antiga volta para a vitrine como disponível.",
  banned:
    "A conta antiga não volta para a vitrine e fica em observação em Contas, no filtro Banidas. A comissão do afiliado que ainda não foi paga é cancelada.",
  sold: "A conta antiga continua como vendida.",
};

interface HandOverFormProps {
  account: Account;
  /** A conta já mudou de dono: abre a mensagem com os dados de acesso. */
  onDone: (target: DeliveryTarget) => void;
}

function OutsideSaleForm({ account, onDone }: HandOverFormProps) {
  const [values, setValues] = useState({
    customerName: "",
    customerWhatsapp: "",
    amount: formatCentsInput(account.price),
    paymentMethod: "pix",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const sell = useMutation(async (deps, raw: unknown) => {
    await sellAccountOutside(deps, raw);
    return true;
  });
  const update = (patch: Partial<typeof values>) => setValues((current) => ({ ...current, ...patch }));

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = outsideSaleSchema.safeParse({ ...values, accountId: account.id, amount: parseMoneyToCents(values.amount) });
    setErrors(result.success ? {} : fieldErrorsOf(result.error));
    if (!result.success) return;
    if (!(await sell.run(result.data))) return;
    onDone({
      code: null,
      accountId: account.id,
      accountHandle: account.handle,
      accountPlatform: account.platform,
      customer: { name: result.data.customerName, whatsapp: result.data.customerWhatsapp },
      total: result.data.amount,
    });
  };

  return (
    <form noValidate onSubmit={onSubmit} aria-busy={sell.pending} className="grid gap-4">
      <TextField
        label="Nome do cliente"
        name="customerName"
        autoCapitalize="words"
        maxLength={80}
        value={values.customerName}
        onChange={(event) => update({ customerName: event.target.value })}
        error={errors.customerName}
      />
      <TextField
        label="WhatsApp do cliente"
        name="customerWhatsapp"
        type="tel"
        inputMode="tel"
        placeholder="(84) 99999-9999"
        value={values.customerWhatsapp}
        onChange={(event) => update({ customerWhatsapp: event.target.value })}
        error={errors.customerWhatsapp}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Valor recebido (R$)"
          name="amount"
          inputMode="decimal"
          value={values.amount}
          onChange={(event) => update({ amount: event.target.value })}
          error={errors.amount}
        />
        <SelectField
          label="Forma de pagamento"
          name="paymentMethod"
          options={PAYMENT_OPTIONS}
          value={values.paymentMethod}
          onChange={(event) => update({ paymentMethod: event.target.value })}
        />
      </div>
      {sell.error && <InlineError message={sell.error.message} />}
      <Button type="submit" size="lg" disabled={sell.pending}>
        {sell.pending ? "Salvando…" : "Marcar vendida e ver os dados"}
      </Button>
      <p className="text-xs text-mist">A conta sai da vitrine e o valor entra no Financeiro de hoje.</p>
    </form>
  );
}

function SwapForm({ account, accounts, onDone }: HandOverFormProps & { accounts: readonly Account[] }) {
  const [query, setQuery] = useState("");
  const [oldAccountId, setOldAccountId] = useState("");
  const [fate, setFate] = useState<OldAccountFate>("restock");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const swap = useMutation(swapCustomerAccount);

  const options = useMemo(() => {
    const needle = normalizeSearch(query);
    const taken = accounts.filter(
      (item) =>
        item.status !== "available" &&
        !item.ban &&
        item.id !== account.id &&
        (item.id === oldAccountId || normalizeSearch(`${item.displayName} ${item.handle}`).includes(needle)),
    );
    return [
      { value: "", label: taken.length === 0 ? "Nenhuma conta vendida com essa busca" : "Escolha a conta" },
      ...taken.map((item) => ({ value: item.id, label: `${item.handle} · ${PLATFORM_LABEL[item.platform]}` })),
    ];
  }, [accounts, account.id, oldAccountId, query]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = accountSwapSchema.safeParse({ oldAccountId, newAccountId: account.id, fate, note });
    setError(result.success ? undefined : fieldErrorsOf(result.error).oldAccountId);
    if (!result.success) return;
    const buyer = await swap.run(result.data);
    if (!buyer) return;
    onDone({
      code: buyer.orderCode,
      accountId: account.id,
      accountHandle: account.handle,
      accountPlatform: account.platform,
      customer: { name: buyer.customerName ?? "Cliente", whatsapp: buyer.customerWhatsapp },
      total: account.price,
    });
  };

  return (
    <form noValidate onSubmit={onSubmit} aria-busy={swap.pending} className="grid gap-4">
      <p className="text-sm text-fog">
        O cliente recebe <strong className="text-white">{account.handle}</strong> no lugar da conta que ele tem hoje.
      </p>
      <TextField label="Buscar a conta do cliente" name="query" type="search" placeholder="Nome ou @" value={query} onChange={(event) => setQuery(event.target.value)} />
      <SelectField
        label="Conta que ele vai devolver"
        name="oldAccountId"
        options={options}
        value={oldAccountId}
        onChange={(event) => setOldAccountId(event.target.value)}
        error={error}
      />
      <div>
        <SegmentedField<OldAccountFate> legend="O que fazer com a conta antiga?" name="fate" columns={3} value={fate} options={FATE_OPTIONS} onChange={setFate} />
        <p className="mt-2 text-xs leading-relaxed text-mist">{FATE_TEXT[fate]}</p>
      </div>
      {fate === "banned" && (
        <TextAreaField
          label="Observação (opcional)"
          name="note"
          rows={2}
          maxLength={MAX_REFUND_NOTE_LENGTH}
          placeholder="Ex.: pedi revisão no TikTok, ver de novo na sexta"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      )}
      {swap.error && <InlineError message={swap.error.message} />}
      <Button type="submit" size="lg" disabled={swap.pending}>
        {swap.pending ? "Trocando…" : "Trocar e ver os dados"}
      </Button>
      <p className="text-xs text-mist">O pedido passa para a conta nova. Nada é lançado de novo no Financeiro.</p>
    </form>
  );
}

function HandOverContent({ account, accounts, onDone }: HandOverFormProps & { accounts: readonly Account[] }) {
  const [mode, setMode] = useState<HandOverMode>("sale");
  return (
    <div className="grid gap-5">
      <SegmentedField<HandOverMode> legend="O que aconteceu?" name="mode" value={mode} options={MODE_OPTIONS} onChange={setMode} />
      {mode === "sale" ? <OutsideSaleForm account={account} onDone={onDone} /> : <SwapForm account={account} accounts={accounts} onDone={onDone} />}
    </div>
  );
}

interface HandOverDialogProps {
  account: Account | null;
  accounts: readonly Account[];
  onClose: () => void;
  onDone: (target: DeliveryTarget) => void;
}

/** Entrega sem passar pelo site: venda fechada por fora ou troca da conta de um cliente. No fim, os dados de acesso. */
export function HandOverDialog({ account, accounts, onClose, onDone }: HandOverDialogProps) {
  return (
    <Modal open={account !== null} title="Enviar sem vender no site" description={account?.handle} onClose={onClose}>
      {account && <HandOverContent key={account.id} account={account} accounts={accounts} onDone={onDone} />}
    </Modal>
  );
}
