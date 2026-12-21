import { ArrowLeft, CalendarClock, Lock, MessageCircle, RotateCcw } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { CheckoutData } from "@/application/schemas";
import { formatBRL } from "@/domain/money";
import { PREORDER_DEADLINE_DAYS, preorderRangeLabel, type PreorderTier } from "@/domain/preorder";
import { STOCK_CATEGORIES, STOCK_CATEGORY_LABEL, type StockCategory } from "@/domain/stock";
import { acceptsPix } from "@/domain/store-settings";
import { Button, ButtonLink } from "@/ui/components/Button";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { useCheckoutForm } from "@/ui/hooks/useCheckoutForm";
import { useDocumentMeta } from "@/ui/hooks/useDocumentMeta";
import { usePlacePreorder, usePreorderOptions } from "@/ui/hooks/useStore";
import { useStoreSettings } from "@/ui/hooks/useStoreSettings";
import { audienceLabel } from "@/ui/lib/account-presenter";
import { savePendingOrder } from "@/ui/lib/pending-order";
import { CheckoutPaymentStep } from "@/ui/sections/checkout/CheckoutPaymentStep";
import { CheckoutProfileFields, useCheckoutSources } from "@/ui/sections/checkout/CheckoutProfileFields";
import { PrefilledNotice, RememberDataField } from "@/ui/sections/checkout/SavedCheckoutControls";

const isStockCategory = (value: string | undefined): value is StockCategory => STOCK_CATEGORIES.some((category) => category === value);

const rangeOf = (tier: PreorderTier) => preorderRangeLabel(tier, audienceLabel(tier).toLowerCase());

/** O que a encomenda promete, ao lado do formulário. */
function PreorderSummary({ tier }: { tier: PreorderTier }) {
  return (
    <aside aria-labelledby="encomenda-resumo" className="rounded-3xl border border-line bg-surface p-5 sm:p-6 lg:sticky lg:top-24">
      <h2 id="encomenda-resumo" className="font-display text-lg font-semibold text-white">
        Sua encomenda
      </h2>
      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex justify-between gap-4 text-mist">
          <dt>Tipo</dt>
          <dd className="text-right text-white">{STOCK_CATEGORY_LABEL[tier.category]}</dd>
        </div>
        <div className="flex justify-between gap-4 text-mist">
          <dt>Faixa</dt>
          <dd className="text-right text-white">{rangeOf(tier)}</dd>
        </div>
        <div className="flex items-baseline justify-between border-t border-line pt-4">
          <dt className="font-semibold text-white">Total</dt>
          <dd className="font-display text-2xl font-bold text-white tabular-nums">{formatBRL(tier.price)}</dd>
        </div>
      </dl>
      <ul className="mt-6 space-y-3 text-xs leading-relaxed text-mist">
        <li className="flex items-start gap-2">
          <CalendarClock aria-hidden className="mt-0.5 size-4 shrink-0 text-electric" />
          <span>
            Você recebe a primeira conta que chegar nessa faixa, em até {PREORDER_DEADLINE_DAYS} dias depois do pagamento.
          </span>
        </li>
        <li className="flex items-start gap-2">
          <RotateCcw aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-300" />
          <span>Se não chegar no prazo, você escolhe: dinheiro de volta ou crédito na loja.</span>
        </li>
        <li className="flex items-start gap-2">
          <MessageCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-electric" />
          <span>Quando a conta chegar, login, senha e o passo a passo vão para o seu WhatsApp.</span>
        </li>
      </ul>
    </aside>
  );
}

function PreorderForm({ tier }: { tier: PreorderTier }) {
  const navigate = useNavigate();
  const placing = usePlacePreorder();
  const submitting = placing.state.status === "submitting";
  const { defaultSource } = useCheckoutSources();
  const pixEnabled = acceptsPix(useStoreSettings());

  const onValid = async (data: CheckoutData) => {
    const placed = await placing.submit(tier, data);
    if (!placed) return;
    persistChoice();
    savePendingOrder({ code: placed.order.code, expiresAt: placed.order.expiresAt });
    navigate(`/pedido/${placed.order.code}`, { replace: true });
  };
  const { values, errors, setField, setAbroad, handleSubmit, prefilled, remember, setRemember, forgetSaved, persistChoice } = useCheckoutForm(
    tier.price,
    onValid,
    defaultSource,
  );

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-8 sm:space-y-10" aria-busy={submitting}>
      {prefilled && <PrefilledNotice onForget={forgetSaved} />}
      <CheckoutProfileFields accounts={[]} values={values} errors={errors} setField={setField} setAbroad={setAbroad} />
      <CheckoutPaymentStep total={tier.price} pixEnabled={pixEnabled} values={values} errors={errors} setField={setField} />
      <RememberDataField checked={remember} onChange={setRemember} />

      {placing.state.status === "error" && (
        <p role="alert" className="rounded-2xl border border-alert/30 bg-alert/[0.07] p-4 text-sm text-white">
          {placing.state.message}
        </p>
      )}

      <div>
        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting ? (
            <>
              <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-ink/30 border-t-ink" />
              Registrando encomenda…
            </>
          ) : (
            <>
              <Lock aria-hidden className="size-4" /> Pagar encomenda · {formatBRL(tier.price)}
            </>
          )}
        </Button>
        <p className="mt-3 text-center text-xs text-mist">Seus dados são usados só para entregar a conta e dar suporte.</p>
      </div>
    </form>
  );
}

function PreorderContent({ category, minFollowers }: { category: StockCategory; minFollowers: number }) {
  const options = usePreorderOptions();
  if (options.status === "loading") {
    return (
      <div aria-busy="true" className="grid grid-cols-1 gap-10 lg:grid-cols-[1.35fr_1fr]">
        <div className="h-[32rem] animate-pulse rounded-3xl bg-white/[0.04]" />
        <div className="h-80 animate-pulse rounded-3xl bg-white/[0.04]" />
      </div>
    );
  }
  if (options.status === "error") return <ErrorState message={options.error.message} onRetry={options.retry} />;

  const tier = options.data.find((option) => option.category === category && option.minFollowers === minFollowers);
  if (!tier || tier.openSlots <= 0) {
    return (
      <EmptyState
        title={tier ? "As vagas dessa faixa acabaram" : "Essa faixa não está aberta para encomenda"}
        description="Pode ter chegado conta no estoque ou as vagas de encomenda acabaram. Veja as contas disponíveis agora."
        action={<ButtonLink to="/contas">Ver contas</ButtonLink>}
      />
    );
  }
  return (
    <div className="grid grid-cols-1 gap-8 sm:gap-10 lg:grid-cols-[1.35fr_1fr] lg:gap-14">
      <PreorderForm tier={tier} />
      <div className="order-first lg:order-none">
        <PreorderSummary tier={tier} />
      </div>
    </div>
  );
}

/** `/encomenda/:category/:min`: paga uma faixa sem conta no estoque e entra na fila da próxima que chegar. */
export default function PreorderPage() {
  const params = useParams();
  const minFollowers = Number(params.min);
  const valid = isStockCategory(params.category) && Number.isInteger(minFollowers) && minFollowers >= 0;
  useDocumentMeta(valid && isStockCategory(params.category) ? `Encomenda ${STOCK_CATEGORY_LABEL[params.category]}` : "Encomenda");

  return (
    <div className="relative pt-24 pb-24 md:pt-32">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <Link to="/contas" className="inline-flex items-center gap-2 text-sm text-mist transition-colors hover:text-white">
          <ArrowLeft aria-hidden className="size-4" /> Voltar para as contas
        </Link>
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-white md:text-4xl">Garantir a próxima</h1>
        <div className="mt-10">
          {valid && isStockCategory(params.category) ? (
            <PreorderContent category={params.category} minFollowers={minFollowers} />
          ) : (
            <EmptyState
              title="Encomenda não encontrada"
              description="O link está incompleto. Escolha a faixa de novo na vitrine."
              action={<ButtonLink to="/contas">Ver contas</ButtonLink>}
            />
          )}
        </div>
      </div>
    </div>
  );
}
