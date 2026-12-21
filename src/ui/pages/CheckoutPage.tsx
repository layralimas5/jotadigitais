import { ArrowLeft, Lock } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { CheckoutData } from "@/application/schemas";
import { isPurchasable, type Account } from "@/domain/account";
import { formatBRL } from "@/domain/money";
import { monetizedWithoutShop } from "@/domain/monetized-notice";
import { acceptsPix } from "@/domain/store-settings";
import { Button, ButtonLink } from "@/ui/components/Button";
import { EmptyState, ErrorState } from "@/ui/components/StateViews";
import { useAnnouncement } from "@/ui/hooks/useAnnouncement";
import { useCart } from "@/ui/hooks/useCart";
import { useCheckoutForm } from "@/ui/hooks/useCheckoutForm";
import { useCheckoutHold } from "@/ui/hooks/useCheckoutHold";
import { useCoupon, type CouponController } from "@/ui/hooks/useCoupon";
import { useDocumentMeta } from "@/ui/hooks/useDocumentMeta";
import { useAccount, useAccounts, useCartAccounts, usePlaceOrder } from "@/ui/hooks/useStore";
import { useStoreSettings } from "@/ui/hooks/useStoreSettings";
import { savePendingOrder } from "@/ui/lib/pending-order";
import { IS_SITE_PREVIEW, PREVIEW_ACCOUNT_SLUG } from "@/ui/lib/site-preview";
import { StorefrontClosed, useStorefrontClosed, useStorefrontVisibility } from "@/ui/components/stock-alert/StorefrontClosed";
import { isShownInStorefront } from "@/domain/storefront";
import { useAccountRelease } from "@/ui/hooks/useAccountRelease";
import { HeldByOtherNotice, HoldExpiredNotice, HolderBusyNotice, UnavailableNotice } from "@/ui/sections/checkout/CheckoutHoldNotices";
import { CheckoutHoldHint, CheckoutHoldTimer } from "@/ui/sections/checkout/CheckoutHoldTimer";
import { holdAnnouncement } from "@/ui/sections/checkout/hold-announcement";
import { CheckoutPaymentStep } from "@/ui/sections/checkout/CheckoutPaymentStep";
import { CheckoutProfileFields, useCheckoutSources } from "@/ui/sections/checkout/CheckoutProfileFields";
import { KeepLoyaltyField } from "@/ui/sections/checkout/KeepLoyaltyField";
import { MonetizedConfirmDialog } from "@/ui/sections/checkout/MonetizedConfirmDialog";
import { PrefilledNotice, RememberDataField } from "@/ui/sections/checkout/SavedCheckoutControls";
import { OrderSummary, subtotalOf } from "@/ui/sections/checkout/OrderSummary";

interface CheckoutFormProps {
  accounts: readonly Account[];
  coupon: CouponController;
  preview: boolean;
  /** Pedido registrado: o carrinho tira as contas compradas. */
  onPlaced?: (accountIds: string[]) => void;
  /** Logo acima do botão de finalizar: quanto falta da pré-reserva. */
  holdHint?: ReactNode;
}

/** Na prévia da aba Site, o formulário só mostra: finalizar não registra pedido. */
function CheckoutForm({ accounts, coupon, preview, onPlaced, holdHint }: CheckoutFormProps) {
  const navigate = useNavigate();
  const placeOrder = usePlaceOrder();
  const submitting = placeOrder.state.status === "submitting";
  const { defaultSource } = useCheckoutSources();

  const monetized = monetizedWithoutShop(accounts);
  // Dados já validados esperando o cliente confirmar que a conta monetizada não tem TikTok Shop.
  const [awaitingConfirmation, setAwaitingConfirmation] = useState<CheckoutData | null>(null);
  const [keepLoyalty, setKeepLoyalty] = useState(false);

  const register = async (data: CheckoutData) => {
    const accountIds = accounts.map((account) => account.id);
    const placed = await placeOrder.submit(accountIds, { ...data, couponCode: coupon.code, keepLoyalty });
    if (!placed) return;
    persistChoice();
    savePendingOrder({ code: placed.order.code, expiresAt: placed.order.expiresAt });
    navigate(`/pedido/${placed.order.code}`, { replace: true });
    onPlaced?.(accountIds);
  };

  const onValid = async (data: CheckoutData) => {
    if (preview) return;
    if (monetized.length > 0) {
      setAwaitingConfirmation(data);
      return;
    }
    await register(data);
  };

  const confirmMonetized = () => {
    const data = awaitingConfirmation;
    setAwaitingConfirmation(null);
    if (data) void register(data);
  };
  const { values, errors, setField, setAbroad, handleSubmit, prefilled, remember, setRemember, forgetSaved, persistChoice } = useCheckoutForm(
    coupon.total,
    onValid,
    defaultSource,
    !preview,
  );
  const pixEnabled = acceptsPix(useStoreSettings());

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-8 sm:space-y-10" aria-busy={submitting}>
      {prefilled && !preview && <PrefilledNotice onForget={forgetSaved} />}
      <CheckoutProfileFields accounts={accounts} values={values} errors={errors} setField={setField} setAbroad={setAbroad} />
      <CheckoutPaymentStep total={coupon.total} pixEnabled={pixEnabled} values={values} errors={errors} setField={setField} />
      <div className="space-y-4">
        <KeepLoyaltyField checked={keepLoyalty} onChange={setKeepLoyalty} disabled={preview} />
        {!preview && <RememberDataField checked={remember} onChange={setRemember} />}
      </div>

      {placeOrder.state.status === "error" && (
        <p role="alert" className="rounded-2xl border border-alert/30 bg-alert/[0.07] p-4 text-sm text-white">
          {placeOrder.state.message}
        </p>
      )}

      <div>
        {holdHint}
        <Button type="submit" size="lg" className="w-full" disabled={submitting || preview || coupon.state.status === "checking"}>
          {submitting || coupon.state.status === "checking" ? (
            <>
              <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-ink/30 border-t-ink" />
              {submitting ? "Registrando pedido…" : "Conferindo o cupom…"}
            </>
          ) : (
            <>
              <Lock aria-hidden className="size-4" /> Finalizar compra · {formatBRL(coupon.total)}
            </>
          )}
        </Button>
        <p className="mt-3 text-center text-xs text-mist">Seus dados são usados só para entregar a conta e dar suporte.</p>
      </div>

      <MonetizedConfirmDialog
        accounts={awaitingConfirmation ? monetized : []}
        onConfirm={confirmMonetized}
        onClose={() => setAwaitingConfirmation(null)}
      />
    </form>
  );
}

interface CheckoutBodyProps {
  accounts: readonly Account[];
  preview?: boolean;
  onPlaced?: (accountIds: string[]) => void;
  /** Topo do checkout: o prazo da pré-reserva ou o aviso de que ela acabou. */
  banner?: ReactNode;
  holdHint?: ReactNode;
}

function CheckoutBody({ accounts, preview = false, onPlaced, banner, holdHint }: CheckoutBodyProps) {
  const coupon = useCoupon(
    accounts.map((account) => account.id),
    subtotalOf(accounts),
    preview,
  );
  return (
    <div className="space-y-6 sm:space-y-8">
      {banner}
      <div className="grid grid-cols-1 gap-8 sm:gap-10 lg:grid-cols-[1.35fr_1fr] lg:gap-14">
        <CheckoutForm accounts={accounts} coupon={coupon} preview={preview} onPlaced={onPlaced} holdHint={holdHint} />
        <div className="order-first lg:order-none">
          <OrderSummary accounts={accounts} coupon={coupon} preview={preview} />
        </div>
      </div>
    </div>
  );
}

interface HeldCheckoutProps {
  accounts: readonly Account[];
  onPlaced?: (accountIds: string[]) => void;
  /** Carrinho: tira as contas que outra pessoa está finalizando, para seguir com as outras. */
  onRemove?: (accountIds: string[]) => void;
}

/**
 * Pré-reserva: ao entrar, as contas ficam guardadas para a pessoa enquanto ela preenche os dados. Quem chega depois
 * vê o aviso no lugar do formulário. Sem pré-reserva (limite, erro, banco antigo), o checkout segue como sempre.
 */
function HeldCheckout({ accounts, onPlaced, onRemove }: HeldCheckoutProps) {
  const isCart = accounts.length > 1;
  const { state, switchHere } = useCheckoutHold(accounts.map((account) => account.id));
  const announcement = useAnnouncement(state.status, holdAnnouncement(state, isCart));

  let content: ReactNode;
  switch (state.status) {
    case "starting":
      content = <CheckoutSkeleton />;
      break;
    case "held_by_other": {
      const heldIds = state.accounts.map((account) => account.id);
      const canDrop = onRemove && heldIds.length < accounts.length;
      content = (
        <HeldByOtherNotice accounts={state.accounts} until={state.until} isCart={isCart} onRemove={canDrop ? () => onRemove(heldIds) : undefined} />
      );
      break;
    }
    case "unavailable":
      content = <UnavailableNotice handles={state.accounts.map((account) => account.handle)} isCart={isCart} />;
      break;
    case "busy":
      content = <HolderBusyNotice accounts={state.accounts} until={state.until} onSwitch={switchHere} />;
      break;
    case "held":
      content = (
        <CheckoutBody
          accounts={accounts}
          onPlaced={onPlaced}
          banner={<CheckoutHoldTimer expiresAt={state.expiresAt} plural={isCart} />}
          holdHint={<CheckoutHoldHint expiresAt={state.expiresAt} plural={isCart} />}
        />
      );
      break;
    case "expired":
      content = <CheckoutBody accounts={accounts} onPlaced={onPlaced} banner={<HoldExpiredNotice plural={isCart} />} />;
      break;
    case "unprotected":
      content = <CheckoutBody accounts={accounts} onPlaced={onPlaced} />;
      break;
  }

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {content}
    </>
  );
}

interface CheckoutContentProps {
  accounts: readonly Account[];
  preview?: boolean;
  /** Conta aberta por link exclusivo: vale mesmo com a vitrine fechada ou o tipo fora do site. */
  released?: boolean;
  onPlaced?: (accountIds: string[]) => void;
  onRemove?: (accountIds: string[]) => void;
}

function CheckoutContent({ accounts, preview = false, released = false, onPlaced, onRemove }: CheckoutContentProps) {
  const isCart = accounts.length > 1;
  const [first] = accounts;
  useDocumentMeta(isCart || !first ? `Checkout de ${accounts.length} contas` : `Checkout ${first.handle}`);
  const visibility = useStorefrontVisibility();

  // Na prévia da aba Site nada é guardado: o formulário só mostra.
  if (preview) return <CheckoutBody accounts={accounts} preview />;
  const unavailable = accounts.filter((account) => !isPurchasable(account) || (!released && !isShownInStorefront(visibility, account)));
  if (unavailable.length > 0) return <UnavailableNotice handles={unavailable.map((account) => account.handle)} isCart={isCart} />;
  return <HeldCheckout accounts={accounts} onPlaced={onPlaced} onRemove={onRemove} />;
}

function CheckoutSkeleton() {
  return (
    <div aria-busy="true" className="grid grid-cols-1 gap-10 lg:grid-cols-[1.35fr_1fr]">
      <div className="h-[32rem] animate-pulse rounded-3xl bg-white/[0.04]" />
      <div className="h-80 animate-pulse rounded-3xl bg-white/[0.04]" />
    </div>
  );
}

function SingleCheckout({ slug, released }: { slug: string; released: boolean }) {
  const account = useAccount(slug);
  const cart = useCart();
  return (
    <>
      {account.status === "loading" && <CheckoutSkeleton />}
      {account.status === "error" && <ErrorState message={account.error.message} onRetry={account.retry} />}
      {account.status === "success" && <CheckoutContent accounts={[account.data]} released={released} onPlaced={cart.clear} />}
    </>
  );
}

/** Checkout do carrinho: todas as contas num pedido, um pagamento só. */
function CartCheckout() {
  const cart = useCart();
  const accounts = useCartAccounts(cart.ids);
  if (cart.count === 0) {
    return (
      <EmptyState
        title="Seu carrinho está vazio"
        description="Escolha as contas na vitrine e adicione ao carrinho para pagar tudo de uma vez."
        action={<ButtonLink to="/contas">Ver contas</ButtonLink>}
      />
    );
  }
  return (
    <>
      {accounts.status === "loading" && <CheckoutSkeleton />}
      {accounts.status === "error" && <ErrorState message={accounts.error.message} onRetry={accounts.retry} />}
      {accounts.status === "success" && (
        <CheckoutContent accounts={accounts.data} onPlaced={cart.clear} onRemove={(ids) => ids.forEach((id) => cart.remove(id))} />
      )}
    </>
  );
}

/** Prévia da aba Site: checkout da primeira conta da vitrine, sem registrar pedido. */
function CheckoutPreview() {
  const accounts = useAccounts({});
  const first = accounts.status === "success" ? accounts.data[0] : undefined;
  return (
    <>
      {accounts.status === "loading" && <CheckoutSkeleton />}
      {accounts.status === "error" && <ErrorState message={accounts.error.message} onRetry={accounts.retry} />}
      {accounts.status === "success" && !first && (
        <EmptyState title="Nenhuma conta no estoque" description="Cadastre uma conta em Contas para ver o checkout." />
      )}
      {first && <CheckoutContent accounts={[first]} preview />}
    </>
  );
}

/** `/checkout/:slug` compra uma conta; `/checkout` compra o carrinho. */
export default function CheckoutPage() {
  const { slug } = useParams();
  const preview = IS_SITE_PREVIEW && slug === PREVIEW_ACCOUNT_SLUG;
  const closed = useStorefrontClosed();
  const release = useAccountRelease(slug ?? null);
  const released = release === "released";

  return (
    <div className="relative pt-24 pb-24 md:pt-32">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <Link
          to={slug ? `/contas/${slug}` : "/carrinho"}
          className="inline-flex items-center gap-2 text-sm text-mist transition-colors hover:text-white"
        >
          <ArrowLeft aria-hidden className="size-4" /> {slug ? "Voltar para a conta" : "Voltar para o carrinho"}
        </Link>
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-white md:text-4xl">
          Finalizar compra
        </h1>
        <div className="mt-10">
          {preview ? (
            <CheckoutPreview />
          ) : release === "checking" ? (
            <CheckoutSkeleton />
          ) : closed && !released ? (
            <StorefrontClosed />
          ) : slug ? (
            <SingleCheckout slug={slug} released={released} />
          ) : (
            <CartCheckout />
          )}
        </div>
      </div>
    </div>
  );
}
