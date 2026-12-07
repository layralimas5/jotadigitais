import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { listPricingRules, removePricingRule, savePricingRule, setPricingRuleActive } from "@/application/admin-use-cases";
import { accountPricingRuleSchema, fieldErrorsOf, ValidationError } from "@/application/schemas";
import { formatFollowersTier, type AccountPricingRule, type AccountPricingRuleData } from "@/domain/account-pricing";
import { formatBRL, formatCentsInput, parseMoneyToCents } from "@/domain/money";
import { AUDIENCE_LABEL } from "@/domain/platform";
import { platformOfStockCategory, STOCK_CATEGORIES, STOCK_CATEGORY_LABEL, type StockCategory } from "@/domain/stock";
import { Button } from "@/ui/components/Button";
import { TextField } from "@/ui/components/form/Fields";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { cn } from "@/ui/lib/cn";
import { FormSection, LoadingBlock, PageHeader } from "../components/AdminUi";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { SelectField, ToggleField } from "../components/FormControls";
import { parseInteger } from "../forms/account-form";
import { useAdminQuery, useMutation } from "../hooks";
import { useToast } from "../toast";

/** A loja não compra mais Facebook: o tipo só aparece para quem já tem faixa dele. */
const RETIRED_CATEGORY: StockCategory = "facebook";

const categoryOptionsFor = (current: StockCategory | null) =>
  STOCK_CATEGORIES.filter((category) => category !== RETIRED_CATEGORY || category === current).map((category) => ({
    value: category,
    label: STOCK_CATEGORY_LABEL[category],
  }));

interface RuleFormValues {
  category: StockCategory;
  minFollowers: string;
  price: string;
  active: boolean;
}

type RuleFormErrors = Partial<Record<keyof RuleFormValues, string>>;

const EMPTY_RULE: RuleFormValues = { category: "shop_full", minFollowers: "", price: "", active: true };

const integerFormat = new Intl.NumberFormat("pt-BR");

/** "seguidores", ou "inscritos" no YouTube. */
const audienceOf = (category: StockCategory) => AUDIENCE_LABEL[platformOfStockCategory(category)].toLowerCase();

const formOf = (rule: AccountPricingRule): RuleFormValues => ({
  category: rule.category,
  minFollowers: integerFormat.format(rule.minFollowers),
  price: formatCentsInput(rule.price),
  active: rule.active,
});

const rawOf = (values: RuleFormValues) => ({
  category: values.category,
  minFollowers: parseInteger(values.minFollowers),
  price: parseMoneyToCents(values.price),
  active: values.active,
});

function validateRule(values: RuleFormValues): { data: AccountPricingRuleData; errors: null } | { data: null; errors: RuleFormErrors } {
  const result = accountPricingRuleSchema.safeParse(rawOf(values));
  return result.success ? { data: result.data, errors: null } : { data: null, errors: fieldErrorsOf(result.error) };
}

interface RuleFormProps {
  initial: AccountPricingRule | null;
  onSaved: (rule: AccountPricingRule) => void;
  onCancel?: () => void;
}

/** Criar e editar usam o mesmo formulário: tipo, a partir de quantos seguidores, preço e se a faixa está ligada. */
function RuleForm({ initial, onSaved, onCancel }: RuleFormProps) {
  const [values, setValues] = useState<RuleFormValues>(initial ? formOf(initial) : EMPTY_RULE);
  const [errors, setErrors] = useState<RuleFormErrors>({});
  const save = useMutation((deps, data: AccountPricingRuleData) => savePricingRule(deps, initial?.id ?? null, data));
  const toast = useToast();

  const set = <K extends keyof RuleFormValues>(field: K, value: RuleFormValues[K]) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateRule(values);
    if (!result.data) {
      setErrors(result.errors);
      return;
    }
    const saved = await save.run(result.data);
    if (!saved) return;
    toast.show(initial ? "Faixa atualizada." : "Faixa adicionada à tabela.");
    if (!initial) setValues({ ...EMPTY_RULE, category: values.category });
    onSaved(saved);
  };

  const serverError = save.error instanceof ValidationError ? null : save.error?.message;
  const followersError = errors.minFollowers ?? (save.error instanceof ValidationError ? save.error.fieldErrors.minFollowers : undefined);

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)} aria-busy={save.pending} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label="Tipo de conta"
          name="category"
          value={values.category}
          options={categoryOptionsFor(initial?.category ?? null)}
          onChange={(event) => set("category", event.target.value as StockCategory)}
          error={errors.category}
        />
        <TextField
          label={`A partir de (${audienceOf(values.category)})`}
          name="minFollowers"
          inputMode="numeric"
          autoComplete="off"
          placeholder="2.000"
          value={values.minFollowers}
          onChange={(event) => set("minFollowers", event.target.value)}
          error={followersError}
        />
        <TextField
          label="Preço (R$)"
          name="price"
          inputMode="decimal"
          autoComplete="off"
          placeholder="520,00"
          value={values.price}
          onChange={(event) => set("price", event.target.value)}
          error={errors.price}
        />
      </div>
      <ToggleField
        label="Faixa ligada"
        description="Desligada, fica guardada na tabela mas não sugere preço na ficha da conta."
        checked={values.active}
        onChange={(active) => set("active", active)}
      />
      {serverError && (
        <p role="alert" className="text-sm font-medium text-[#ff7a7a]">
          {serverError}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={save.pending}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={save.pending}>
          {initial ? "Salvar faixa" : (
            <>
              <Plus aria-hidden className="size-4" /> Adicionar faixa
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

interface RuleRowProps {
  rule: AccountPricingRule;
  editing: boolean;
  onEdit: () => void;
  onDone: () => void;
  onChanged: () => void;
  onRemove: () => void;
}

function RuleRow({ rule, editing, onEdit, onDone, onChanged, onRemove }: RuleRowProps) {
  const toggle = useMutation(setPricingRuleActive);
  const toast = useToast();
  const switchId = useId();
  const tier = `${STOCK_CATEGORY_LABEL[rule.category]} a partir de ${formatFollowersTier(rule.minFollowers)}`;

  if (editing) {
    return (
      <li className="rounded-2xl border border-electric/40 bg-ink p-4">
        <RuleForm
          initial={rule}
          onCancel={onDone}
          onSaved={() => {
            onDone();
            onChanged();
          }}
        />
      </li>
    );
  }

  const onToggle = async (active: boolean) => {
    const saved = await toggle.run(rule, active);
    if (!saved) {
      toast.show("Não deu para mudar a faixa. Tente de novo.", "error");
      return;
    }
    toast.show(`${tier}: ${active ? "ligada" : "desligada"}.`);
    onChanged();
  };

  return (
    <li
      className={cn(
        "flex flex-col gap-3 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
        rule.active ? "border-line-strong bg-ink" : "border-line bg-ink/40",
      )}
    >
      <div className={cn("min-w-0", !rule.active && "opacity-60")}>
        <p className="text-sm text-fog">
          A partir de <strong className="text-white tabular-nums">{integerFormat.format(rule.minFollowers)}</strong> {audienceOf(rule.category)}
        </p>
        <p className="font-display text-lg font-semibold text-white tabular-nums">{formatBRL(rule.price)}</p>
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor={switchId} className="flex cursor-pointer items-center gap-2 rounded-full px-2 py-1.5 text-xs text-mist has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-electric">
          <input
            id={switchId}
            type="checkbox"
            role="switch"
            className="sr-only"
            checked={rule.active}
            disabled={toggle.pending}
            aria-label={`${tier}: ${rule.active ? "ligada" : "desligada"}`}
            onChange={(event) => void onToggle(event.target.checked)}
          />
          <span aria-hidden className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", rule.active ? "bg-electric" : "bg-line-strong")}>
            <span className={cn("absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform", rule.active && "translate-x-5")} />
          </span>
          <span aria-hidden>{rule.active ? "Ligada" : "Desligada"}</span>
        </label>
        <Button variant="ghost" className="size-10 px-0" aria-label={`Editar ${tier}`} onClick={onEdit}>
          <Pencil aria-hidden className="size-4" />
        </Button>
        <Button variant="ghost" className="size-10 px-0 hover:text-[#ff7a7a]" aria-label={`Remover ${tier}`} onClick={onRemove}>
          <Trash2 aria-hidden className="size-4" />
        </Button>
      </div>
    </li>
  );
}

function groupByCategory(rules: readonly AccountPricingRule[]): { category: StockCategory; rules: AccountPricingRule[] }[] {
  return STOCK_CATEGORIES.map((category) => ({ category, rules: rules.filter((rule) => rule.category === category) })).filter(
    (group) => group.rules.length > 0,
  );
}

export default function AccountPricingPage() {
  const rules = useAdminQuery(listPricingRules, "pricing-rules");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AccountPricingRule | null>(null);
  const remove = useMutation(async (deps, id: string) => {
    await removePricingRule(deps, id);
    return true;
  });
  const toast = useToast();

  const onConfirmRemove = async () => {
    if (!removing) return;
    const removed = await remove.run(removing.id);
    if (!removed) {
      toast.show("Não deu para remover a faixa. Tente de novo.", "error");
      return;
    }
    toast.show("Faixa removida da tabela.");
    setRemoving(null);
    rules.reload();
  };

  return (
    <div className="space-y-6">
      <Link to="/admin/contas" className="inline-flex items-center gap-2 text-sm text-mist hover:text-white focus-visible:outline-2 focus-visible:outline-electric">
        <ArrowLeft aria-hidden className="size-4" /> Voltar para as contas
      </Link>
      <PageHeader
        title="Tabela de preços"
        description="Preço de cada tipo de conta por faixa de seguidores. Na ficha da conta, o sistema sugere o preço da faixa ligada com o maior mínimo que a conta alcança; conta nova já vem com ele preenchido."
      />

      <FormSection title="Nova faixa" description="Ex.: Shop piloto a partir de 1.000 seguidores, R$ 420; Shop ativo a partir de 2.000, R$ 520.">
        <RuleForm initial={null} onSaved={() => rules.reload()} />
      </FormSection>

      {rules.status === "loading" && <LoadingBlock />}
      {rules.status === "error" && <ErrorState message={rules.error.message} onRetry={rules.reload} />}
      {rules.status === "success" && rules.data.length === 0 && (
        <EmptyState title="Nenhuma faixa ainda" description="Adicione a primeira faixa acima e ela já passa a sugerir o preço na ficha das contas." />
      )}
      {rules.status === "success" &&
        groupByCategory(rules.data).map((group) => (
          <section key={group.category} aria-labelledby={`pricing-${group.category}`} className="space-y-3">
            <h2 id={`pricing-${group.category}`} className="text-sm font-medium text-fog">
              {STOCK_CATEGORY_LABEL[group.category]}
            </h2>
            <ul className="space-y-2">
              {group.rules.map((rule) => (
                <RuleRow
                  key={rule.id}
                  rule={rule}
                  editing={editingId === rule.id}
                  onEdit={() => setEditingId(rule.id)}
                  onDone={() => setEditingId(null)}
                  onChanged={rules.reload}
                  onRemove={() => setRemoving(rule)}
                />
              ))}
            </ul>
          </section>
        ))}

      <ConfirmDialog
        open={removing !== null}
        title="Remover esta faixa?"
        description={
          removing ? (
            <>
              <strong className="text-white">
                {STOCK_CATEGORY_LABEL[removing.category]} a partir de {integerFormat.format(removing.minFollowers)} {audienceOf(removing.category)} ({formatBRL(removing.price)})
              </strong>{" "}
              sai da tabela. O preço das contas já cadastradas não muda. Para só pausar, desligue a faixa.
            </>
          ) : null
        }
        confirmLabel="Remover"
        pending={remove.pending}
        onConfirm={() => void onConfirmRemove()}
        onClose={() => {
          setRemoving(null);
          remove.reset();
        }}
      />
    </div>
  );
}
